import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_PREFERENCES,
  type CalibrationProps,
  type HeadSelectGesture,
  type PreferencesRepo,
} from "../../contracts";
import { SelectableTile, useSection } from "../components";
import { computeCalibration, type CalibrationSamples } from "./calibration";
import {
  gestureScore,
  MAX_SENSITIVITY,
  MIN_SENSITIVITY,
  readCalibration,
  type HeadCalibration as StoredCalibration,
  type HeadFrame,
} from "./gestures";
import type { HeadTracker, startHeadTracker } from "./tracker";
import styles from "./head.module.css";

/** What the calibration screen needs from the adapter. */
export interface HeadCalibrationHost {
  /** Same repository the adapter reads, so saved thresholds apply at once. */
  readonly preferences: PreferencesRepo;
  beginCalibration(): void;
  endCalibration(): void;
  readonly openTracker: typeof startHeadTracker;
}

type Phase =
  | "intro"
  | "starting"
  | "neutral"
  | "left"
  | "right"
  | "gesture"
  | "done"
  | "failed";

const GESTURE_NAMES: Record<HeadSelectGesture, string> = {
  mouthOpen: "open your mouth",
  browRaise: "raise your eyebrows",
  longBlink: "close your eyes",
  neutralDwell: "hold still",
};

const INSTRUCTIONS: Record<Phase, (gesture: HeadSelectGesture) => string> = {
  intro: () => "Sit comfortably facing the camera, then choose Start.",
  starting: () => "Starting the camera…",
  neutral: () => "Look straight ahead and keep still.",
  left: () => "Turn your head comfortably to the left and hold.",
  right: () => "Turn your head comfortably to the right and hold.",
  gesture: (gesture) => `Look ahead and ${GESTURE_NAMES[gesture]}. Hold it.`,
  done: () => "Calibration saved. Head control is ready.",
  failed: () => "Calibration did not finish.",
};

/** Step length and the settle time at its start that is not sampled. */
const STEPS: {
  phase: "neutral" | "left" | "right" | "gesture";
  ms: number;
  settleMs: number;
}[] = [
  { phase: "neutral", ms: 3000, settleMs: 0 },
  { phase: "left", ms: 3000, settleMs: 1000 },
  { phase: "right", ms: 3000, settleMs: 1000 },
  { phase: "gesture", ms: 3000, settleMs: 500 },
];

const SECTION = "head-calibration";

/** Head calibration (ticket T19): neutral, left, right, then the selection gesture. */
export function HeadCalibration({
  head,
  onComplete,
  onCancel,
}: CalibrationProps & { head: HeadCalibrationHost }) {
  const { preferences } = head;
  useSection({ id: SECTION, label: "Head calibration" });
  const [phase, setPhase] = useState<Phase>("intro");
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [gesture, setGesture] = useState<HeadSelectGesture>(
    DEFAULT_PREFERENCES.headSelectGesture,
  );
  const [stored, setStored] = useState<StoredCalibration>(() =>
    readCalibration(null),
  );
  const run = useRef<AbortController | undefined>(undefined);
  const tracker = useRef<HeadTracker | undefined>(undefined);
  const started = useRef(false);
  const stopRun = useCallback(() => {
    run.current?.abort();
    run.current = undefined;
    tracker.current?.stop();
    tracker.current = undefined;
  }, []);

  useEffect(() => {
    let live = true;
    const load = (prefs: typeof DEFAULT_PREFERENCES) => {
      if (!live) return;
      setGesture(prefs.headSelectGesture);
      setStored(readCalibration(prefs.headCalibration));
    };
    void preferences.get().then(load, () => {});
    const unsubscribe = preferences.subscribe(load);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [preferences]);

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden || !run.current) return;
      stopRun();
      setMessage("Calibration was interrupted. Keep this screen visible and try again.");
      setPhase("failed");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopRun();
      if (started.current) {
        started.current = false;
        head.endCalibration();
      }
    };
  }, [head, stopRun]);

  async function saveSetting(patch: Partial<StoredCalibration>, signal?: AbortSignal) {
    const prefs = await preferences.get();
    signal?.throwIfAborted();
    await preferences.update({
      headCalibration: { ...readCalibration(prefs.headCalibration), ...patch },
    });
  }

  async function start() {
    if (run.current) return;
    const attempt = new AbortController();
    run.current = attempt;
    const alive = () => !attempt.signal.aborted;
    if (!started.current) {
      started.current = true;
      head.beginCalibration();
    }
    setMessage("");
    setPhase("starting");
    setProgress(0);

    const samples: CalibrationSamples = {
      neutralYaw: [],
      neutralGesture: [],
      leftYaw: [],
      rightYaw: [],
      gesture: [],
    };
    let collect: ((frame: HeadFrame & { yaw: number }) => void) | undefined;
    try {
      const camera = await head.openTracker(
        (frame) => {
          if (alive() && frame.yaw !== null) collect?.({ ...frame, yaw: frame.yaw });
        },
        undefined,
        attempt.signal,
      );
      if (!alive()) {
        camera.stop();
        return;
      }
      tracker.current = camera;
    } catch {
      if (alive())
        fail("The camera could not be started. Check camera permission.");
      return;
    }
    for (const step of STEPS) {
      if (step.phase === "gesture" && gesture === "neutralDwell") continue;
      setPhase(step.phase);
      let begin: number | undefined;
      collect = undefined;
      await new Promise<void>((resolve) => {
        const timer = setInterval(() => {
          if (!alive()) {
            clearInterval(timer);
            resolve();
            return;
          }
          const now = performance.now();
          begin ??= now;
          const elapsed = now - begin;
          setProgress(Math.min(1, elapsed / step.ms));
          if (elapsed >= step.settleMs && !collect)
            collect = (frame) => {
              const score = gestureScore(gesture, frame.scores);
              if (step.phase === "neutral") {
                samples.neutralYaw.push(frame.yaw);
                samples.neutralGesture.push(score);
              } else if (step.phase === "left") samples.leftYaw.push(frame.yaw);
              else if (step.phase === "right") samples.rightYaw.push(frame.yaw);
              else samples.gesture.push(score);
            };
          if (elapsed >= step.ms) {
            clearInterval(timer);
            resolve();
          }
        }, 50);
      });
      if (!alive()) return;
    }
    collect = undefined;
    tracker.current?.stop();
    tracker.current = undefined;

    const outcome = computeCalibration(samples, gesture);
    if (!outcome.ok) {
      fail(outcome.message);
      return;
    }
    try {
      await saveSetting(outcome.calibration, attempt.signal);
    } catch {
      if (alive()) fail("The calibration could not be saved on this device.");
      return;
    }
    if (!alive()) return;
    run.current = undefined;
    setPhase("done");
    onComplete({ ok: true });
  }

  function fail(text: string) {
    stopRun();
    setMessage(text);
    setPhase("failed");
    onComplete({ ok: false, message: text });
  }

  const busy = phase !== "intro" && phase !== "done" && phase !== "failed";

  return (
    <section
      className={styles.calibration}
      aria-labelledby="head-calibration-title"
    >
      <h1 id="head-calibration-title">Head control calibration</h1>
      <p className={styles.instruction} aria-live="polite">
        {INSTRUCTIONS[phase](gesture)}
      </p>
      <progress
        className={styles.meter}
        max={1}
        value={busy ? progress : phase === "done" ? 1 : 0}
        aria-label="Step progress"
      />
      {message && (
        <p className={styles.error} role="alert">
          {message}
        </p>
      )}
      <div className={styles.controls}>
        <SelectableTile
          id="head-calibration-start"
          sectionId={SECTION}
          label={phase === "intro" ? "Start" : "Calibrate again"}
          disabled={busy}
          onActivate={() => void start()}
        />
        <SelectableTile
          id="head-calibration-cancel"
          sectionId={SECTION}
          label={phase === "done" ? "Finish" : "Cancel"}
          onActivate={() => {
            stopRun();
            if (phase === "done") onComplete({ ok: true });
            else onCancel();
          }}
        />
      </div>
      <label className={styles.field}>
        Sensitivity
        <input
          type="range"
          min={MIN_SENSITIVITY}
          max={MAX_SENSITIVITY}
          step={0.1}
          value={stored.sensitivity}
          onChange={(event) =>
            void saveSetting({ sensitivity: Number(event.target.value) })
          }
        />
        <output>{stored.sensitivity.toFixed(1)}×</output>
      </label>
      <label className={styles.field}>
        <input
          type="checkbox"
          checked={stored.debugOverlay === 1}
          onChange={(event) =>
            void saveSetting({ debugOverlay: event.target.checked ? 1 : 0 })
          }
        />
        Show head tracking debug overlay
      </label>
    </section>
  );
}
