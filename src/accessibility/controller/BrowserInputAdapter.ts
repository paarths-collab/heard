import type {
  InputAdapter,
  InputAdapterStatus,
  Listener,
  SelectionController,
  Unsubscribe,
} from "../../contracts";

/** Common listener and timer ownership for the two synchronous browser inputs. */
export abstract class BrowserInputAdapter implements InputAdapter {
  abstract readonly method: "pointer" | "switch";
  abstract readonly label: string;
  get id() {
    return this.method;
  }

  protected abstract connect(controller: SelectionController): Unsubscribe;
  private disconnect?: Unsubscribe;
  private readonly listeners = new Set<Listener<InputAdapterStatus>>();
  get status() {
    return this.disconnect ? ("tracking" as const) : ("idle" as const);
  }

  protected durationMs = 1500;
  setDuration(ms: number) {
    this.durationMs = Number.isFinite(ms)
      ? Math.max(800, Math.min(3000, ms))
      : 1500;
  }

  async start(controller: SelectionController) {
    this.stop();
    this.disconnect = this.connect(controller);
    this.emit();
  }

  stop() {
    if (!this.disconnect) return;
    this.disconnect();
    this.disconnect = undefined;
    this.emit();
  }

  onStatusChange(listener: Listener<InputAdapterStatus>) {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const listener of this.listeners) listener(this.status);
  }
}
