import { lazy, Suspense, type ComponentType } from "react";
import {
  DEFAULT_PREFERENCES,
  type CalibrationProps,
  type InputAdapter,
  type InputAdapterStatus,
  type Listener,
  type LocalPreferences,
  type PreferencesRepo,
  type SelectionController,
  type Unsubscribe,
} from "../../contracts";
import {
  HeadGestureMachine,
  readCalibration,
  type HeadEvent,
  type HeadFrame,
  type HeadSettings,
} from "./gestures";
import { HeadOverlay } from "./overlay";
import { startHeadTracker, type HeadTracker } from "./tracker";

// Loaded on demand: it imports the selection components, which import the registry.
const HeadCalibration = lazy(async () => ({
  default: (await import("./HeadCalibration")).HeadCalibration,
}));

export function settingsFrom(prefs: LocalPreferences): HeadSettings {
  return {
    calibration: readCalibration(prefs.headCalibration),
    gesture: prefs.headSelectGesture,
    holdMs: prefs.headSelectHoldMs,
    neutralDwellMs: prefs.headNeutralDwellMs,
  };
}

/**
 * Hands-free control by head turns (focus) and a facial gesture (select),
 * using MediaPipe Face Landmarker locally (spec §4.2, A3).
 */
export class HeadControlAdapter implements InputAdapter {
  readonly id = "head";
  readonly method = "head";
  readonly label = "Head control";
  readonly CalibrationComponent: ComponentType<CalibrationProps>;

  private currentStatus: InputAdapterStatus = "idle";
  private readonly listeners = new Set<Listener<InputAdapterStatus>>();
  private readonly machine = new HeadGestureMachine(
    settingsFrom(DEFAULT_PREFERENCES),
  );
  private controller?: SelectionController;
  private tracker?: HeadTracker;
  private opening?: AbortController;
  private overlay?: HeadOverlay;
  private cleanup: Unsubscribe[] = [];
  /** Incremented on every start and stop, so a slow start cannot outlive a stop. */
  private generation = 0;
  private calibrating = false;

  constructor(
    readonly preferences: PreferencesRepo,
    /** Opens the camera; replaced in tests. Also used by the calibration screen. */
    readonly openTracker: typeof startHeadTracker = startHeadTracker,
  ) {
    const Calibration = (props: CalibrationProps) => (
      <Suspense fallback={<p role="status">Loading calibration…</p>}>
        <HeadCalibration {...props} head={this} />
      </Suspense>
    );
    Calibration.displayName = "HeadCalibrationScreen";
    this.CalibrationComponent = Calibration;
  }

  get status() {
    return this.currentStatus;
  }

  onStatusChange(listener: Listener<InputAdapterStatus>): Unsubscribe {
    this.listeners.add(listener);
    listener(this.currentStatus);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async start(controller: SelectionController) {
    this.stop();
    const generation = ++this.generation;
    this.controller = controller;
    this.overlay = new HeadOverlay();
    this.overlay.mount();

    let prefs: LocalPreferences;
    try {
      prefs = await this.preferences.get();
    } catch {
      prefs = DEFAULT_PREFERENCES;
    }
    if (generation !== this.generation) return;
    this.apply(prefs);
    this.cleanup.push(this.preferences.subscribe((next) => this.apply(next)));
    // Release the camera while the page is hidden; reopen it when visible again.
    const hidden = () => {
      if (document.hidden) {
        this.handle({ t: performance.now(), yaw: null });
        this.closeCamera();
        this.setStatus("lost");
      } else if (!this.tracker && !this.calibrating) {
        void this.openCamera(generation).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", hidden);
    this.cleanup.push(() =>
      document.removeEventListener("visibilitychange", hidden),
    );

    if (controller.getState().activeSectionId === null)
      controller.moveFocus("next");
    if (!this.calibrating) await this.openCamera(generation);
  }

  stop() {
    this.generation++;
    this.closeCamera();
    for (const dispose of this.cleanup.splice(0)) dispose();
    this.overlay?.unmount();
    this.overlay = undefined;
    this.controller = undefined;
    this.machine.reset();
    this.setStatus("idle");
  }

  /** Release the camera for the calibration screen; tracking resumes afterwards. */
  beginCalibration() {
    this.calibrating = true;
    this.closeCamera();
    if (this.controller) this.setStatus("calibrating");
  }

  endCalibration() {
    this.calibrating = false;
    if (this.controller) void this.openCamera(this.generation).catch(() => {});
  }

  private async openCamera(generation: number) {
    if (this.opening || this.tracker || document.hidden) return;
    const attempt = new AbortController();
    const { signal } = attempt;
    this.opening = attempt;
    this.machine.reset();
    try {
      const tracker = await this.openTracker(
        (frame) => {
          if (!signal.aborted) this.handle(frame);
        },
        undefined,
        signal,
      );
      if (
        signal.aborted ||
        generation !== this.generation ||
        this.calibrating ||
        document.hidden
      ) {
        tracker.stop();
        return;
      }
      this.tracker = tracker;
      this.setStatus("lost");
    } catch (error) {
      if (signal.aborted || generation !== this.generation) return;
      this.setStatus("error");
      throw error;
    } finally {
      if (this.opening === attempt) this.opening = undefined;
    }
  }

  private closeCamera() {
    this.opening?.abort();
    this.opening = undefined;
    this.tracker?.stop();
    this.tracker = undefined;
    this.machine.reset();
  }

  private apply(prefs: LocalPreferences) {
    const settings = settingsFrom(prefs);
    this.machine.configure(settings);
    this.overlay?.setDebug(settings.calibration.debugOverlay === 1);
  }

  private handle(frame: HeadFrame) {
    if (!this.tracker || !this.controller) return;
    const events = this.machine.update(frame);
    this.setStatus(this.machine.snapshot.tracking ? "tracking" : "lost");
    for (const event of events) this.dispatch(event, this.controller);
    this.overlay?.render(
      this.currentStatus,
      this.machine.snapshot,
      frame.scores,
    );
  }

  private dispatch(event: HeadEvent, controller: SelectionController) {
    const state = controller.getState();
    if (event.type === "select") {
      if (state.coolingDown) return;
      // At target level, the step after the last tile is Back, as in switch scanning.
      if (state.level === "target" && state.focusedTargetId === null)
        controller.exitSection();
      else controller.confirm(this.method);
      return;
    }
    if (state.level === "target" && state.activeSectionId !== null) {
      const ids: (string | null)[] = controller
        .getTargets(state.activeSectionId)
        .map((target) => target.id);
      ids.push(null);
      const index = ids.indexOf(state.focusedTargetId);
      const step = event.direction === "next" ? 1 : -1;
      controller.focus(ids[(index + step + ids.length) % ids.length] ?? null);
    } else {
      controller.moveFocus(event.direction);
    }
  }

  private setStatus(status: InputAdapterStatus) {
    if (status === this.currentStatus) return;
    this.currentStatus = status;
    this.overlay?.render(status, this.machine.snapshot);
    for (const listener of [...this.listeners]) listener(status);
  }
}
