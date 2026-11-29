import { useEffect, useRef, useState } from "react";
import type { CalibrationProps, InputMethod } from "../../contracts";
import { useInputMethod } from "../../app/layout/useInputMethod";
import { useServices } from "../../app/services/ServicesProvider";
import { useSection, useSelectable } from "../components";
import type { GazeAdapter } from "./GazeAdapter";
import {
  pixels,
  scoreValidation,
  trainingPoints,
  validationPoints,
  type Point,
} from "./geometry";
import styles from "./gaze.module.css";

const SECTION = "gaze-calibration";
const positions = [...trainingPoints, ...validationPoints];
type Score = ReturnType<typeof scoreValidation>;
type Phase = "intro" | "opening" | "running" | "result" | "error";

function Control({ label, action }: { label: string; action(): void }) {
  const { selection } = useServices();
  const method = useInputMethod();
  const id = SECTION + "/" + label;
  const { ref, focused } = useSelectable({
    id,
    label,
    sectionId: SECTION,
    onActivate: action,
  });
  return (
    <button
      type="button"
      ref={ref}
      data-focused={focused}
      onClick={() => {
        // A helper can use the keyboard or mouse even before gaze has qualified.
        // Pointer input may already have confirmed this click in its capture listener.
        if (method === "pointer" || selection.getState().coolingDown) return;
        selection.focus(id);
        selection.confirm("pointer");
      }}
    >
      {label}
    </button>
  );
}

export default function GazeCalibration({
  gaze,
  onComplete,
  onCancel,
}: CalibrationProps & { gaze: GazeAdapter }) {
  const { preferences } = useServices();
  useSection({ id: SECTION, label: "Webcam gaze calibration" });
  const [phase, setPhase] = useState<Phase>("intro");
  const [step, setStep] = useState(0);
  const [threshold, setThreshold] = useState(80);
  const [result, setResult] = useState<Score>();
  const [error, setError] = useState("");
  const run = useRef<AbortController | undefined>(undefined);
  const tracker =
    useRef<Awaited<ReturnType<GazeAdapter["beginCalibration"]>> | undefined>(undefined);
  const samples = useRef<(Point | null)[][]>([]);
  const collecting = useRef<number | null>(null);
  const size = useRef({ width: 0, height: 0 });

  useEffect(() => {
    function interrupt(message: string) {
      if (!run.current) return;
      run.current.abort();
      run.current = undefined;
      collecting.current = null;
      if (gaze.status !== "idle") gaze.failCalibration();
      setError(message);
      setPhase("error");
    }
    const hide = () => {
      if (document.hidden)
        interrupt(
          "Calibration was interrupted. Keep this screen visible and try again.",
        );
    };
    const resize = () =>
      interrupt("Screen size changed. Start again at this size.");
    const unsubscribe = gaze.onStatusChange((status) => {
      if (status === "idle" && tracker.current)
        interrupt("The input method changed during calibration.");
    });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", hide);
    return () => {
      unsubscribe();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", hide);
      if (run.current) {
        run.current.abort();
        run.current = undefined;
        gaze.failCalibration();
      }
    };
  }, [gaze]);

  async function start() {
    if (run.current) return;
    const attempt = new AbortController();
    run.current = attempt;
    tracker.current = undefined;
    setPhase("opening");
    setError("");
    setResult(undefined);
    collecting.current = null;
    samples.current = validationPoints.map(() => []);
    try {
      const prefs = await preferences.update({ inputMethod: "gaze" });
      attempt.signal.throwIfAborted();
      tracker.current = await gaze.beginCalibration(prefs, (point) => {
        if (collecting.current !== null)
          samples.current[collecting.current]!.push(point);
      });
      attempt.signal.throwIfAborted();
      size.current = { width: window.innerWidth, height: window.innerHeight };
      setStep(0);
      setPhase("running");
    } catch {
      if (attempt.signal.aborted) return;
      run.current = undefined;
      setError(
        "Could not start webcam gaze. Check camera permission and try again.",
      );
      setPhase("error");
    }
  }

  useEffect(() => {
    if (phase !== "running" || !run.current) return;
    const attempt = run.current;
    const training = step < trainingPoints.length;
    const point = pixels(positions[step]!, size.current);
    let interval: ReturnType<typeof setInterval> | undefined;
    const settle = setTimeout(() => {
      if (attempt.signal.aborted) return;
      if (training) {
        const record = () => {
          if (!attempt.signal.aborted)
            tracker.current?.recordScreenPosition(point.x, point.y, "click");
        };
        record();
        interval = setInterval(record, 100);
      } else collecting.current = step - trainingPoints.length;
    }, 800);
    const finish = setTimeout(
      () => {
        clearInterval(interval);
        if (attempt.signal.aborted) return;
        collecting.current = null;
        if (step + 1 < positions.length) {
          setStep(step + 1);
        } else {
          run.current = undefined;
          const measured = scoreValidation(
            samples.current,
            size.current,
            threshold / 100,
          );
          gaze.finishCalibration(measured.passed);
          setResult(measured);
          setPhase("result");
        }
      },
      800 + (training ? 1500 : 2000),
    );
    return () => {
      clearTimeout(settle);
      clearTimeout(finish);
      clearInterval(interval);
      collecting.current = null;
    };
  }, [gaze, phase, step, threshold]);

  function cancel() {
    if (run.current) {
      run.current.abort();
      run.current = undefined;
      gaze.failCalibration();
    }
    onCancel();
  }
  async function fallback(method: InputMethod) {
    try {
      await preferences.update({ inputMethod: method });
      onComplete({
        ok: false,
        accuracy: result?.accuracy,
        message: error || "Validation did not pass.",
      });
    } catch {
      setError("Could not save this input method. Try again.");
    }
  }
  const failed = phase === "error" || (result && !result.passed);
  const done = phase === "result" || phase === "error";
  const position = positions[step]!;
  return (
    <section className={styles.screen} aria-label="Webcam gaze calibration">
      {phase === "running" ? (
        <>
          <p className={styles.caption} role="status">
            {step < 9
              ? `Calibration ${step + 1} of 9`
              : `Validation ${step - 8} of 4`}
          </p>
          <div
            className={styles.dot}
            aria-label="Look at the centre of this target"
            style={{
              left: position.x * 100 + "%",
              top: position.y * 100 + "%",
            }}
          />
          <div className={styles.cancel} data-at-top={position.y > 0.5}>
            <Control label="Cancel" action={cancel} />
          </div>
        </>
      ) : (
        <>
          <h1>Webcam gaze calibration</h1>
          {phase === "intro" && (
            <p>
              A helper can start the camera. Keep your head comfortable and look
              at the centre of each circle. Nine points train the tracker, then
              four new points measure accuracy. Eye tracking runs on this
              device; camera images are never saved or sent.
            </p>
          )}
          {phase === "intro" && (
            <Control
              label={`Required accuracy ${threshold}%`}
              action={() =>
                setThreshold(threshold === 100 ? 70 : threshold + 10)
              }
            />
          )}
          {phase === "opening" && (
            <p role="status">
              Starting camera. Allow camera access if prompted.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {result && (
            <div role="status">
              <h2>
                {result.passed ? "Validation passed" : "Validation failed"}
              </h2>
              <p>
                {(result.accuracy * 100).toFixed(1)}% in the correct quadrant (
                {threshold}% required). Median error{" "}
                {result.median === null
                  ? "unavailable"
                  : Math.round(result.median) + " px"}
                .
              </p>
              <table>
                <caption>Validation by target</caption>
                <thead>
                  <tr>
                    <th>Quadrant</th>
                    <th>Correct / samples</th>
                    <th>Median error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.targets.map((target, index) => (
                    <tr key={index}>
                      <th scope="row">
                        {
                          [
                            "Top left",
                            "Top right",
                            "Bottom left",
                            "Bottom right",
                          ][index]
                        }
                      </th>
                      <td>
                        {target.hits} / {target.count}
                      </td>
                      <td>
                        {target.median === null
                          ? "No estimate"
                          : Math.round(target.median) + " px"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className={styles.actions}>
            {failed ? (
              <>
                <p>
                  Gaze selection is disabled. Choose another input method or try
                  calibration again.
                </p>
                <Control
                  label="Head control"
                  action={() => void fallback("head")}
                />
                <Control
                  label="External eye tracker"
                  action={() => void fallback("pointer")}
                />
                <Control
                  label="Switch scanning"
                  action={() => void fallback("switch")}
                />
                <Control label="Try again" action={() => void start()} />
              </>
            ) : (
              <>
                {phase === "intro" && (
                  <Control
                    label="Start calibration"
                    action={() => void start()}
                  />
                )}
                {done && result?.passed ? (
                  <Control
                    label="Continue"
                    action={() =>
                      onComplete({ ok: true, accuracy: result.accuracy })
                    }
                  />
                ) : (
                  <Control label="Cancel" action={cancel} />
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
