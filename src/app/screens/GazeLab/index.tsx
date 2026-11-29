import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LabExit } from "../../components/LabExit";
import { startHeadTracker, type HeadTracker } from "../../../accessibility/head/tracker";
import {
  pixels,
  scoreValidation,
  trainingPoints,
  validationPoints,
  type Point,
} from "../../../accessibility/gaze/geometry";
import {
  fitGaze,
  irisFeatures,
  predictGaze,
  type GazeModel,
  type GazeSample,
  type Landmark,
} from "../../../accessibility/gaze/iris";
import styles from "./gazeLab.module.css";

type Phase = "idle" | "starting" | "ready" | "calibrating" | "live" | "measuring" | "result" | "error";
type Score = ReturnType<typeof scoreValidation>;

const SETTLE_MS = 700;
const TRAIN_MS = 1200;
const MEASURE_MS = 1600;
const BLINK_HOLD_MS = 400;
const SMOOTHING = 0.35;
// Eye corners, lids and iris centres drawn on the preview.
const EYE_POINTS = [33, 133, 159, 145, 362, 263, 386, 374];
const IRIS_POINTS = [468, 473];

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });

/**
 * A helper's check of webcam eye tracking: camera preview with iris points,
 * nine-point calibration, a live gaze dot and the same four-point accuracy
 * score the app uses. Everything runs on this device and nothing is stored.
 */
export default function GazeLab() {
  const navigate = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const tracker = useRef<HeadTracker | null>(null);
  const run = useRef<AbortController | null>(null);
  /** Bumped by every start, stop and unmount; a start that resolves late stops itself. */
  const lifetime = useRef(0);

  const latest = useRef<number[] | null>(null);
  const seenAt = useRef(-Infinity);
  const model = useRef<GazeModel | null>(null);
  const smooth = useRef<Point | null>(null);
  const training = useRef<GazeSample[]>([]);
  const collect = useRef<((features: number[], point: Point | null) => void) | null>(null);
  const stats = useRef({ face: false, open: false, h: 0, v: 0, frames: 0 });

  const [phase, setPhase] = useState<Phase>("idle");
  const [target, setTarget] = useState<Point | null>(null);
  const [step, setStep] = useState("");
  const [shown, setShown] = useState({ face: false, open: false, h: 0, v: 0, fps: 0 });
  const [score, setScore] = useState<Score>();
  const [error, setError] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  /** Samples in the current calibration; 0 until one succeeds. */
  const [calibratedWith, setCalibratedWith] = useState(0);

  function onFrame(points: readonly Landmark[] | undefined, lost: boolean, t: number) {
    const features = lost ? null : irisFeatures(points);
    stats.current.frames++;
    stats.current.face = !lost && !!points;
    stats.current.open = !!features;
    if (features) {
      latest.current = features;
      seenAt.current = t;
      stats.current.h = features[0]!;
      stats.current.v = features[1]!;
    } else if (lost || t - seenAt.current > BLINK_HOLD_MS) {
      latest.current = null;
    }
    draw(points);

    let point: Point | null = null;
    if (latest.current && model.current) {
      const raw = predictGaze(model.current, latest.current);
      smooth.current = smooth.current
        ? {
            x: smooth.current.x + SMOOTHING * (raw.x - smooth.current.x),
            y: smooth.current.y + SMOOTHING * (raw.y - smooth.current.y),
          }
        : raw;
      point = smooth.current;
    } else smooth.current = null;
    if (latest.current) collect.current?.(latest.current, point);

    const marker = dot.current;
    if (marker) {
      marker.hidden = !point;
      if (point) marker.style.transform = `translate(${point.x}px, ${point.y}px)`;
    }
  }

  function draw(points: readonly Landmark[] | undefined) {
    const context = canvas.current?.getContext("2d");
    const source = video.current;
    if (!context || !source || !canvas.current) return;
    const { width, height } = canvas.current;
    context.clearRect(0, 0, width, height);
    if (!points) return;
    const plot = (index: number, radius: number, colour: string) => {
      const p = points[index];
      if (!p) return;
      context.beginPath();
      context.arc(p.x * width, p.y * height, radius, 0, Math.PI * 2);
      context.fillStyle = colour;
      context.fill();
    };
    EYE_POINTS.forEach((index) => plot(index, 2.5, "#9be7d4"));
    IRIS_POINTS.forEach((index) => plot(index, 4, "#ffd166"));
  }

  // Refresh the readout a few times a second rather than on every frame.
  useEffect(() => {
    let last = 0;
    const timer = setInterval(() => {
      const s = stats.current;
      setShown({ face: s.face, open: s.open, h: s.h, v: s.v, fps: (s.frames - last) * 2 });
      last = s.frames;
    }, 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => () => {
    lifetime.current++;
    run.current?.abort();
    tracker.current?.stop();
    tracker.current = null;
  }, []);

  async function startCamera() {
    if (!video.current) return;
    const mine = ++lifetime.current;
    tracker.current?.stop();
    tracker.current = null;
    setPhase("starting");
    setError("");
    try {
      const started = await startHeadTracker(
        (frame) => onFrame(frame.points, frame.yaw === null, frame.t),
        video.current,
      );
      // Stopped, restarted or left the page while the camera was opening:
      // release it at once so the camera light never stays on.
      if (mine !== lifetime.current) {
        started.stop();
        return;
      }
      tracker.current = started;
      setCameraOn(true);
      setPhase("ready");
    } catch {
      if (mine !== lifetime.current) return;
      setError("Could not start the camera. Allow camera access and try again.");
      setPhase("error");
    }
  }

  function stopCamera() {
    lifetime.current++;
    run.current?.abort();
    tracker.current?.stop();
    tracker.current = null;
    model.current = null;
    training.current = [];
    setCameraOn(false);
    setCalibratedWith(0);
    setTarget(null);
    setPhase("idle");
  }

  async function calibrate() {
    run.current?.abort();
    const attempt = new AbortController();
    run.current = attempt;
    training.current = [];
    model.current = null;
    setCalibratedWith(0);
    setScore(undefined);
    setPhase("calibrating");
    const size = { width: window.innerWidth, height: window.innerHeight };
    try {
      for (const [index, position] of trainingPoints.entries()) {
        const point = pixels(position, size);
        setTarget(point);
        setStep(`Look at the dot: ${index + 1} of ${trainingPoints.length}`);
        await sleep(SETTLE_MS, attempt.signal);
        collect.current = (features) => training.current.push({ features, ...point });
        await sleep(TRAIN_MS, attempt.signal);
        collect.current = null;
      }
      model.current = fitGaze(training.current);
      setTarget(null);
      if (!model.current) {
        setError("Not enough eye data. Check lighting and that your eyes are visible, then calibrate again.");
        setPhase("error");
        return;
      }
      setCalibratedWith(training.current.length);
      setStep("");
      setPhase("live");
    } catch {
      collect.current = null;
    }
  }

  async function measure() {
    run.current?.abort();
    const attempt = new AbortController();
    run.current = attempt;
    setPhase("measuring");
    const size = { width: window.innerWidth, height: window.innerHeight };
    const samples: (Point | null)[][] = validationPoints.map(() => []);
    try {
      for (const [index, position] of validationPoints.entries()) {
        setTarget(pixels(position, size));
        setStep(`Accuracy check: ${index + 1} of ${validationPoints.length}`);
        await sleep(SETTLE_MS, attempt.signal);
        collect.current = (_features, point) => samples[index]!.push(point);
        await sleep(MEASURE_MS, attempt.signal);
        collect.current = null;
      }
      setTarget(null);
      setStep("");
      setScore(scoreValidation(samples, size, 0.8));
      setPhase("result");
    } catch {
      collect.current = null;
    }
  }

  const running = phase === "calibrating" || phase === "measuring";
  const camera = cameraOn;
  const calibrated = calibratedWith > 0;

  return (
    <section className={styles.lab} aria-labelledby="gaze-lab-title">
      {!running && (
        <header className={styles.header}>
          <h1 id="gaze-lab-title">Gaze Lab</h1>
          <p>
            Check webcam eye tracking before using it. Sit about an arm’s length from the screen with
            your face lit from the front. Everything runs on this device; nothing is saved or sent.
          </p>
          <div className={styles.controls}>
            {!camera ? (
              <button type="button" className={styles.primary} onClick={() => void startCamera()} disabled={phase === "starting"}>
                {phase === "starting" ? "Starting camera…" : "Start camera"}
              </button>
            ) : (
              <>
                <button type="button" className={styles.primary} onClick={() => void calibrate()}>
                  {calibrated ? "Calibrate again" : "Calibrate (9 dots)"}
                </button>
                <button type="button" onClick={() => void measure()} disabled={!calibrated}>
                  Measure accuracy
                </button>
                <button type="button" onClick={stopCamera}>
                  Stop camera
                </button>
              </>
            )}
            <LabExit
              id="gaze-lab"
              section="Gaze Lab"
              label="Back to settings"
              onExit={() => {
                stopCamera();
                navigate("/settings?section=Input+method");
              }}
            />
          </div>

          <dl className={styles.readout} aria-live="polite">
            <div><dt>Face</dt><dd data-ok={shown.face}>{camera ? (shown.face ? "Found" : "Not found") : "–"}</dd></div>
            <div><dt>Eyes</dt><dd data-ok={shown.open}>{camera ? (shown.open ? "Open" : "Closed or hidden") : "–"}</dd></div>
            <div><dt>Iris (h, v)</dt><dd>{camera && shown.open ? `${shown.h.toFixed(2)}, ${shown.v.toFixed(2)}` : "–"}</dd></div>
            <div><dt>Frames per second</dt><dd>{camera ? shown.fps : "–"}</dd></div>
            <div><dt>Calibration</dt><dd data-ok={calibrated}>{calibrated ? `${calibratedWith} samples` : "Not yet"}</dd></div>
          </dl>

          {phase === "live" && (
            <p role="status">The dot follows where the tracker thinks you are looking. Look at each corner of the screen.</p>
          )}
          {phase === "result" && score && (
            <div className={styles.result} data-pass={score.passed} role="status">
              <strong>{score.passed ? "Ready for eye control" : "Not accurate enough yet"}</strong>
              <span>
                {(score.accuracy * 100).toFixed(0)}% of looks in the right quarter of the screen (80% needed)
                {score.median !== null ? ` · median error ${Math.round(score.median)} px` : ""}
              </span>
              {!score.passed && (
                <span>Try brighter, even light on your face, keep your head still, and calibrate again. Head control or Mac Head Pointer are steadier options.</span>
              )}
            </div>
          )}
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </header>
      )}

      {running && <p className={styles.step} role="status">{step}</p>}
      {target && (
        <div
          className={styles.target}
          style={{ transform: `translate(${target.x}px, ${target.y}px)` }}
          aria-hidden="true"
        />
      )}
      <div ref={dot} className={styles.gaze} hidden aria-hidden="true" />

      <figure className={styles.preview} data-visible={camera}>
        <video ref={video} muted playsInline aria-label="Camera preview" />
        <canvas ref={canvas} width={640} height={480} aria-hidden="true" />
        <figcaption>Yellow: irises · Green: eye corners and lids</figcaption>
      </figure>
    </section>
  );
}
