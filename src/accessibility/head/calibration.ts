import type { HeadSelectGesture } from "../../contracts";
import type { HeadCalibration } from "./gestures";

export interface CalibrationSamples {
  neutralYaw: number[];
  neutralGesture: number[];
  leftYaw: number[];
  rightYaw: number[];
  /** Empty for neutral dwell, which needs no gesture sample. */
  gesture: number[];
}

/** Fewest face-detected frames per step; about half a second at 20 fps. */
export const MIN_SAMPLES = 10;
/** Smallest accepted turn from neutral, degrees. */
export const MIN_TURN_DEGREES = 4;
/** Smallest accepted gesture rise above rest. */
export const MIN_GESTURE_RANGE = 0.15;

/** Callers ensure `values` is not empty. */
function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
  );
}

export type CalibrationOutcome =
  | {
      ok: true;
      calibration: Omit<HeadCalibration, "sensitivity" | "debugOverlay">;
    }
  | { ok: false; message: string };

/** Turn measured samples into stored thresholds, or explain why they cannot be used. */
export function computeCalibration(
  samples: CalibrationSamples,
  gesture: HeadSelectGesture,
): CalibrationOutcome {
  const steps: [number[], string][] = [
    [samples.neutralYaw, "Face not found while looking ahead."],
    [samples.leftYaw, "Face not found during the left turn."],
    [samples.rightYaw, "Face not found during the right turn."],
  ];
  if (gesture !== "neutralDwell")
    steps.push([
      samples.gesture,
      "Face not found during the selection gesture.",
    ]);
  for (const [values, message] of steps)
    if (values.length < MIN_SAMPLES) return { ok: false, message };

  const neutralYaw = quantile(samples.neutralYaw, 0.5);
  const leftYaw = quantile(samples.leftYaw, 0.5);
  const rightYaw = quantile(samples.rightYaw, 0.5);
  const left = leftYaw - neutralYaw;
  const right = rightYaw - neutralYaw;
  if (Math.abs(left) < MIN_TURN_DEGREES || Math.abs(right) < MIN_TURN_DEGREES)
    return {
      ok: false,
      message: "The turns were too small. Try turning a little further.",
    };
  if (Math.sign(left) === Math.sign(right))
    return {
      ok: false,
      message: "Left and right turns looked the same. Please try again.",
    };

  const gestureBaseline = samples.neutralGesture.length
    ? quantile(samples.neutralGesture, 0.5)
    : 0;
  let gesturePeak = gestureBaseline + 0.5;
  if (gesture !== "neutralDwell") {
    gesturePeak = quantile(samples.gesture, 0.8);
    if (gesturePeak - gestureBaseline < MIN_GESTURE_RANGE)
      return {
        ok: false,
        message:
          "The selection gesture was not detected clearly. Please try again.",
      };
  }
  return {
    ok: true,
    calibration: {
      neutralYaw,
      leftYaw,
      rightYaw,
      gestureBaseline,
      gesturePeak,
    },
  };
}
