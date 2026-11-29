import { startHeadTracker } from "../head/tracker";
import type { Point } from "./geometry";
import { fitGaze, irisFeatures, predictGaze, type GazeModel, type GazeSample } from "./iris";

/** The calls the gaze adapter and calibration make on any webcam gaze engine. */
export interface GazeTracker {
  pause(): void;
  resume(): Promise<unknown>;
  recordScreenPosition(x: number, y: number, type?: "click"): void;
}

/** A blink this short keeps the last iris position, so it does not cancel a dwell. */
const BLINK_HOLD_MS = 400;
/** Exponential smoothing of predicted points; higher follows the eyes faster. */
const SMOOTHING = 0.35;

/**
 * Webcam eye tracking with MediaPipe iris landmarks, on this device.
 * Calibration samples fit a small regression from iris and head position to
 * screen position. Frames and samples never leave the device and are not stored.
 */
export async function openIrisTracker(
  predict: (point: Point | null) => void,
  signal: AbortSignal,
): Promise<GazeTracker> {
  const samples: GazeSample[] = [];
  let model: GazeModel | null = null;
  let latest: number[] | null = null;
  let seenAt = -Infinity;
  let smooth: Point | null = null;
  let paused = false;

  const tracker = await startHeadTracker((frame) => {
    if (signal.aborted || paused) return;
    const features = frame.yaw === null ? null : irisFeatures(frame.points);
    if (features) {
      latest = features;
      seenAt = frame.t;
    } else if (frame.yaw === null || frame.t - seenAt > BLINK_HOLD_MS) {
      latest = null;
    }
    if (!latest || !model) {
      smooth = null;
      predict(null);
      return;
    }
    const point = predictGaze(model, latest);
    smooth = smooth
      ? { x: smooth.x + SMOOTHING * (point.x - smooth.x), y: smooth.y + SMOOTHING * (point.y - smooth.y) }
      : point;
    predict(smooth);
  });
  if (signal.aborted) {
    tracker.stop();
    signal.throwIfAborted();
  }
  signal.addEventListener("abort", () => tracker.stop(), { once: true });

  return {
    recordScreenPosition(x, y) {
      if (!latest) return;
      samples.push({ features: latest, x, y });
      model = fitGaze(samples);
    },
    pause() {
      paused = true;
      smooth = null;
    },
    async resume() {
      paused = false;
    },
  };
}
