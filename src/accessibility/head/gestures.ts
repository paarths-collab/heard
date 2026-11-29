import type { HeadSelectGesture } from "../../contracts";

/** Blendshape scores (0–1) by MediaPipe category name. */
export type BlendshapeScores = Partial<Record<string, number>>;

/** One processed camera frame. `yaw` is `null` when no face was found. */
export interface HeadFrame {
  /** Frame time in milliseconds. */
  t: number;
  /** Head yaw in degrees, or `null` when tracking is lost. */
  yaw: number | null;
  scores?: BlendshapeScores;
  /** Normalised face landmarks, including irises; used by webcam eye tracking. */
  points?: readonly { x: number; y: number }[];
}

/**
 * Calibrated values stored in `LocalPreferences.headCalibration`.
 * Left and right yaw are measured, so the sign convention of the camera does not matter.
 */
export interface HeadCalibration {
  neutralYaw: number;
  leftYaw: number;
  rightYaw: number;
  /** Selection gesture score at rest. */
  gestureBaseline: number;
  /** Selection gesture score while performing it. */
  gesturePeak: number;
  /** Scales thresholds: higher means smaller movements count. 0.5–2. */
  sensitivity: number;
  /** 1 shows the debug overlay. */
  debugOverlay: number;
}

export const DEFAULT_CALIBRATION: Readonly<HeadCalibration> = Object.freeze({
  neutralYaw: 0,
  leftYaw: 20,
  rightYaw: -20,
  gestureBaseline: 0.05,
  gesturePeak: 0.6,
  sensitivity: 1,
  debugOverlay: 0,
});

export const MIN_SENSITIVITY = 0.5;
export const MAX_SENSITIVITY = 2;
/** A turn must stay past its threshold this long to count (A3). */
export const TURN_HOLD_MS = 150;
/** Long blink needs the eyes closed at least this long (A3). */
export const LONG_BLINK_MS = 1000;

export interface HeadSettings {
  calibration: HeadCalibration;
  gesture: HeadSelectGesture;
  /** Hold time for the selection gesture, 300–2000 ms. */
  holdMs: number;
  /** Neutral dwell time when `gesture` is `"neutralDwell"`. */
  neutralDwellMs: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Merge stored opaque values over the defaults, ignoring anything that is not a finite number. */
export function readCalibration(
  stored: Record<string, number> | null | undefined,
): HeadCalibration {
  const result: HeadCalibration = { ...DEFAULT_CALIBRATION };
  for (const key of Object.keys(result) as (keyof HeadCalibration)[]) {
    const value = stored?.[key];
    if (typeof value === "number" && Number.isFinite(value))
      result[key] = value;
  }
  result.sensitivity = clamp(
    result.sensitivity,
    MIN_SENSITIVITY,
    MAX_SENSITIVITY,
  );
  return result;
}

/**
 * Fractions of the calibrated range. A turn or gesture triggers at `trigger`
 * and must fall below the lower `release` before the next one counts.
 */
export function thresholds(sensitivity: number) {
  const s = clamp(sensitivity, MIN_SENSITIVITY, MAX_SENSITIVITY);
  const turn = clamp(0.6 / s, 0.25, 0.9);
  const gesture = clamp(0.5 / s, 0.2, 0.9);
  return {
    turnTrigger: turn,
    turnRelease: turn / 2,
    gestureTrigger: gesture,
    gestureRelease: gesture / 2,
  };
}

/** Yaw in degrees from MediaPipe's 4×4 column-major facial transformation matrix. */
export function yawFromMatrix(data: ArrayLike<number>): number | null {
  const r02 = data[8];
  const r22 = data[10];
  if (data.length < 16 || r02 === undefined || r22 === undefined) return null;
  // Rotation about the vertical axis: atan2(R[0][2], R[2][2]); R[i][j] = data[j * 4 + i].
  const yaw = (Math.atan2(r02, r22) * 180) / Math.PI;
  return Number.isFinite(yaw) ? yaw : null;
}

/** Raw 0–1 score of the chosen selection gesture. */
export function gestureScore(
  gesture: HeadSelectGesture,
  scores: BlendshapeScores = {},
): number {
  const get = (name: string) => scores[name] ?? 0;
  switch (gesture) {
    case "mouthOpen":
      return get("jawOpen");
    case "browRaise":
      return Math.max(
        get("browInnerUp"),
        (get("browOuterUpLeft") + get("browOuterUpRight")) / 2,
      );
    case "longBlink":
      return Math.min(get("eyeBlinkLeft"), get("eyeBlinkRight"));
    case "neutralDwell":
      return 0;
  }
}

export type HeadEvent =
  { type: "move"; direction: "prev" | "next" } | { type: "select" };

export interface HeadSnapshot {
  tracking: boolean;
  /** Yaw relative to neutral, degrees. */
  yawOffset: number;
  /** Turn toward the calibrated left (positive) or right extreme, as a fraction. */
  left: number;
  right: number;
  /** Selection gesture as a fraction of the calibrated range. */
  gesture: number;
  /** Selection progress 0–1. */
  selectProgress: number;
}

/**
 * Amendment A3 gesture state machine. Left and right move focus only; a
 * separate blendshape gesture (or optional neutral dwell) selects. Tracking
 * loss cancels everything and disarms until the face is neutral again.
 */
export class HeadGestureMachine {
  private settings: HeadSettings;
  private turn: { direction: "prev" | "next"; since: number } | null = null;
  private turnArmed = false;
  private selectArmed = false;
  private selectSince: number | null = null;
  private snap: HeadSnapshot = {
    tracking: false,
    yawOffset: 0,
    left: 0,
    right: 0,
    gesture: 0,
    selectProgress: 0,
  };

  constructor(settings: HeadSettings) {
    this.settings = settings;
  }

  get snapshot(): Readonly<HeadSnapshot> {
    return this.snap;
  }

  /** Change settings; cancels any partial selection. */
  configure(settings: HeadSettings) {
    this.settings = settings;
    this.selectSince = null;
    this.selectArmed = false;
    this.snap = { ...this.snap, selectProgress: 0 };
  }

  /** Forget all partial gestures and wait for a neutral face before counting again. */
  reset() {
    this.turn = null;
    this.turnArmed = false;
    this.selectArmed = false;
    this.selectSince = null;
    this.snap = { ...this.snap, tracking: false, selectProgress: 0 };
  }

  update(frame: HeadFrame): HeadEvent[] {
    if (frame.yaw === null || !Number.isFinite(frame.yaw)) {
      this.reset();
      return [];
    }

    const { calibration: cal, gesture } = this.settings;
    const limits = thresholds(cal.sensitivity);
    const offset = frame.yaw - cal.neutralYaw;
    const left = ratio(offset, cal.leftYaw - cal.neutralYaw);
    const right = ratio(offset, cal.rightYaw - cal.neutralYaw);
    const neutral = left < limits.turnRelease && right < limits.turnRelease;
    const direction =
      left >= limits.turnTrigger
        ? "prev"
        : right >= limits.turnTrigger
          ? "next"
          : null;
    const events: HeadEvent[] = [];

    // Turns: cross the threshold, hold, then return past the lower threshold.
    if (neutral) this.turnArmed = true;
    if (!direction || !this.turnArmed) {
      this.turn = null;
    } else if (this.turn?.direction !== direction) {
      this.turn = { direction, since: frame.t };
    } else if (frame.t - this.turn.since >= TURN_HOLD_MS) {
      events.push({ type: "move", direction });
      this.turn = null;
      this.turnArmed = false;
      if (gesture === "neutralDwell") this.selectArmed = true;
    }

    // Selection.
    const range = Math.max(0.05, cal.gesturePeak - cal.gestureBaseline);
    const score =
      gesture === "neutralDwell"
        ? 0
        : (gestureScore(gesture, frame.scores) - cal.gestureBaseline) / range;
    let progress = 0;
    if (gesture === "neutralDwell") {
      // Armed only by a completed move, so returning to neutral once selects at most once.
      if (neutral && this.selectArmed) {
        this.selectSince ??= frame.t;
        progress = (frame.t - this.selectSince) / this.settings.neutralDwellMs;
      } else this.selectSince = null;
    } else {
      if (score <= limits.gestureRelease) this.selectArmed = true;
      if (neutral && this.selectArmed && score >= limits.gestureTrigger) {
        this.selectSince ??= frame.t;
        progress = (frame.t - this.selectSince) / this.holdMs();
      } else this.selectSince = null;
    }
    if (progress >= 1) {
      events.push({ type: "select" });
      progress = 0;
      this.selectSince = null;
      this.selectArmed = false;
    }

    this.snap = {
      tracking: true,
      yawOffset: offset,
      left,
      right,
      gesture: score,
      selectProgress: Math.max(0, progress),
    };
    return events;
  }

  private holdMs() {
    const hold = clamp(this.settings.holdMs, 300, 2000);
    return this.settings.gesture === "longBlink"
      ? Math.max(hold, LONG_BLINK_MS)
      : hold;
  }
}

function ratio(offset: number, range: number) {
  return Math.abs(range) < 1e-6 ? 0 : offset / range;
}
