import { lazy, Suspense } from "react";
import type {
  CalibrationProps,
  InputAdapter,
  InputAdapterStatus,
  Listener,
  LocalPreferences,
  SelectionController,
} from "../../contracts";
import { GazeDwell, gazePanel } from "./dwell";
import type { Point } from "./geometry";
import { openTracker } from "./tracker";
import { openIrisTracker, type GazeTracker } from "./irisTracker";

/**
 * Iris tracking on MediaPipe first: it is steadier than WebGazer for four large
 * targets. WebGazer remains the fallback where the iris engine cannot start.
 * A refused camera is not retried with the other engine.
 */
async function openGazeTracker(
  save: boolean,
  predict: (point: Point | null) => void,
  signal: AbortSignal,
): Promise<GazeTracker> {
  // Test environments and very old browsers have no camera API; use the fallback there.
  if (typeof navigator.mediaDevices?.getUserMedia === "function") {
    try {
      return await openIrisTracker(predict, signal);
    } catch (error) {
      if (signal.aborted || (error instanceof DOMException && error.name === "NotAllowedError"))
        throw error;
    }
  }
  return openTracker(save, predict, signal);
}

const Calibration = lazy(() => import("./GazeCalibration"));

export class GazeAdapter implements InputAdapter {
  readonly id = "gaze";
  readonly method = "gaze";
  readonly label = "Webcam gaze (experimental)";
  readonly CalibrationComponent = (props: CalibrationProps) => (
    <Suspense fallback={<p role="status">Loading gaze calibration…</p>}>
      <Calibration {...props} gaze={this} />
    </Suspense>
  );
  private state: InputAdapterStatus = "idle";
  private listeners = new Set<Listener<InputAdapterStatus>>();
  private controller?: SelectionController;
  private dwell?: GazeDwell;
  private observer?: MutationObserver;
  private tracker?: GazeTracker;
  private camera?: AbortController;
  private validated = false;
  private paused = false;
  private collect?: (point: Point | null) => void;
  // WebGazer is a singleton. A late permission response must finish teardown
  // before another camera engine starts.
  pendingCamera?: Promise<void>;
  private duration = 1500;

  constructor(
    private readonly pendingHead = (): Promise<void> | undefined => undefined,
  ) {}

  get status() {
    return this.state;
  }

  onStatusChange(listener: Listener<InputAdapterStatus>) {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private statusChanged(next: InputAdapterStatus) {
    if (this.state === next) return;
    this.state = next;
    this.listeners.forEach((listener) => listener(next));
  }

  async start(controller: SelectionController) {
    this.stop();
    this.controller = controller;
    this.dwell = new GazeDwell(controller);
    document.addEventListener("visibilitychange", this.syncVisibility);
    window.addEventListener("resize", this.syncVisibility);
    this.observer = new MutationObserver(this.syncVisibility);
    this.observer.observe(document.getElementById("root") ?? document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "inert", "class", "style", "data-gaze"],
    });
  }

  stop() {
    this.closeCamera();
    this.controller = undefined;
    this.dwell = undefined;
    this.observer?.disconnect();
    document.removeEventListener("visibilitychange", this.syncVisibility);
    window.removeEventListener("resize", this.syncVisibility);
    this.statusChanged("idle");
  }

  private closeCamera() {
    this.validated = false;
    this.collect = undefined;
    this.dwell?.reset();
    this.camera?.abort();
    this.camera = undefined;
    this.tracker = undefined;
    this.paused = false;
  }

  private syncVisibility = () => {
    if (!this.tracker || !this.controller) return;
    const hide =
      document.hidden ||
      (!this.collect &&
        (!this.validated || !gazePanel(this.controller.getTargets())));
    if (hide === this.paused) return;
    this.paused = hide;
    if (hide) {
      this.dwell?.reset();
      this.tracker.pause();
      if (this.validated) this.statusChanged("lost");
    } else {
      const camera = this.camera;
      void this.tracker.resume().catch(() => {
        if (this.camera === camera) this.failCalibration();
      });
    }
  };

  async beginCalibration(
    prefs: Pick<LocalPreferences, "gazeSaveAcrossSessions" | "dwellMs">,
    collect: (point: Point | null) => void,
  ) {
    if (!this.controller)
      throw new Error("Choose webcam gaze to start calibration.");
    this.closeCamera();
    const camera = new AbortController();
    this.camera = camera;
    this.collect = collect;
    this.duration = Number.isFinite(prefs.dwellMs)
      ? Math.min(3000, Math.max(800, prefs.dwellMs))
      : 1500;
    this.statusChanged("calibrating");
    const opening = async () => {
      await Promise.all([this.pendingCamera, this.pendingHead()]);
      camera.signal.throwIfAborted();
      const tracker = await openGazeTracker(
        prefs.gazeSaveAcrossSessions,
        (point) => {
          if (camera.signal.aborted || document.hidden || this.paused) return;
          if (this.collect) this.collect(point);
          else if (this.validated) {
            this.statusChanged(point ? "tracking" : "lost");
            this.dwell?.update(point, this.duration);
          }
        },
        camera.signal,
      );
      camera.signal.throwIfAborted();
      this.tracker = tracker;
      this.syncVisibility();
      return tracker;
    };
    const ready = opening();
    const settled = ready.then(
      () => {},
      () => {},
    );
    this.pendingCamera = settled;
    try {
      return await ready;
    } catch (error) {
      if (this.camera === camera) this.failCalibration();
      throw error;
    } finally {
      if (this.pendingCamera === settled) this.pendingCamera = undefined;
    }
  }

  finishCalibration(passed: boolean) {
    if (!this.tracker || !this.collect || !passed) {
      this.failCalibration();
      return;
    }
    this.collect = undefined;
    this.validated = true;
    this.statusChanged("lost");
    this.syncVisibility();
  }

  failCalibration() {
    this.closeCamera();
    this.statusChanged("error");
  }
}
