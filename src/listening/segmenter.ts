/** Timing and threshold settings for {@link Segmenter}. */
export interface SegmenterOptions {
  /** Noise-floor measurement at start. */
  calibrationMs: number;
  /** Quiet time that ends an utterance. */
  silenceMs: number;
  /** Longest utterance. */
  maxMs: number;
  /** Utterances with less speech than this are discarded. */
  minMs: number;
  /** Threshold is the noise floor times this factor... */
  floorFactor: number;
  /** ...but never below this absolute RMS level. */
  minThreshold: number;
}

export const DEFAULT_SEGMENTER_OPTIONS: Readonly<SegmenterOptions> = {
  calibrationMs: 1000,
  silenceMs: 700,
  maxMs: 12_000,
  minMs: 400,
  floorFactor: 2.5,
  minThreshold: 0.02,
};

export type SegmenterState = "calibrating" | "idle" | "speech" | "paused";

/** What the caller must do after a level sample. */
export type SegmentEvent =
  | { type: "calibrated"; threshold: number }
  /** Begin capturing an utterance. */
  | { type: "start" }
  /** Finish the capture and transcribe it. */
  | { type: "end"; reason: "silence" | "max" }
  /** Throw the capture away (too short, or paused while speaking). */
  | { type: "discard" };

/**
 * Pure utterance segmenter driven by RMS level samples (0 to 1) and their
 * timestamps. Measures the noise floor, then starts an utterance above the
 * threshold and ends it after `silenceMs` below it or at `maxMs`.
 */
export class Segmenter {
  private readonly options: SegmenterOptions;
  private current: SegmenterState = "calibrating";
  private calibrationStart: number | null = null;
  private calibrationLevels: number[] = [];
  private threshold = 0;
  private speechStart = 0;
  private lastLoud = 0;
  private armed = false;

  /**
   * @param autoStart When false (Record Next Question mode), an utterance
   *   starts only after {@link arm}.
   */
  constructor(
    public autoStart = true,
    options: Partial<SegmenterOptions> = {},
  ) {
    this.options = { ...DEFAULT_SEGMENTER_OPTIONS, ...options };
  }

  get state(): SegmenterState {
    return this.current;
  }

  /** True while waiting for one manually requested utterance. */
  get isArmed(): boolean {
    return this.armed;
  }

  /** Allow exactly one utterance to start, even when `autoStart` is false. */
  arm(): void {
    this.armed = true;
  }

  /** Feed one level sample taken at `now` (ms). */
  push(level: number, now: number): SegmentEvent[] {
    const o = this.options;
    switch (this.current) {
      case "paused":
        return [];
      case "calibrating": {
        this.calibrationStart ??= now;
        this.calibrationLevels.push(level);
        if (now - this.calibrationStart < o.calibrationMs) return [];
        const floor =
          this.calibrationLevels.reduce((sum, value) => sum + value, 0) /
          this.calibrationLevels.length;
        this.threshold = Math.max(o.minThreshold, floor * o.floorFactor);
        this.current = "idle";
        return [{ type: "calibrated", threshold: this.threshold }];
      }
      case "idle":
        if (level <= this.threshold || !(this.autoStart || this.armed)) {
          return [];
        }
        this.current = "speech";
        this.speechStart = now;
        this.lastLoud = now;
        return [{ type: "start" }];
      case "speech": {
        if (level > this.threshold) this.lastLoud = now;
        if (now - this.speechStart >= o.maxMs) return this.finish("max");
        if (now - this.lastLoud >= o.silenceMs) return this.finish("silence");
        return [];
      }
    }
  }

  /** Stop reacting to levels; discards an utterance in progress. */
  pause(): SegmentEvent[] {
    const wasSpeech = this.current === "speech";
    if (this.current === "calibrating") this.restartCalibration();
    this.current = "paused";
    return wasSpeech ? [{ type: "discard" }] : [];
  }

  /** Resume after {@link pause}. Re-calibrates if calibration never finished. */
  resume(): void {
    if (this.current !== "paused") return;
    this.current = this.threshold ? "idle" : "calibrating";
  }

  private restartCalibration(): void {
    this.calibrationStart = null;
    this.calibrationLevels = [];
  }

  private finish(reason: "silence" | "max"): SegmentEvent[] {
    this.current = "idle";
    if (this.lastLoud - this.speechStart < this.options.minMs) {
      return [{ type: "discard" }];
    }
    this.armed = false;
    return [{ type: "end", reason }];
  }
}
