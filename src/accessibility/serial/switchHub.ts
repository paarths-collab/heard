import type { SwitchEvent } from "./protocol";

export type SwitchSource = "arduino" | "emulator";
export interface SwitchStatus {
  /** Where switch events currently come from, or `null` when none is connected. */
  source: SwitchSource | null;
  /** The board has sent its hello or a ping. */
  ready: boolean;
  /** Last event received, for display. */
  last: SwitchEvent | null;
  error: string;
}

type Listener<T> = (value: T) => void;

/**
 * One place for switch events from any source. The app reacts to events here,
 * so the emulated board and a real one take exactly the same path.
 */
export class SwitchHub {
  private status: SwitchStatus = { source: null, ready: false, last: null, error: "" };
  private readonly eventListeners = new Set<Listener<SwitchEvent>>();
  private readonly statusListeners = new Set<Listener<SwitchStatus>>();

  getStatus(): SwitchStatus {
    return this.status;
  }

  onEvent(listener: Listener<SwitchEvent>) {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  onStatus(listener: Listener<SwitchStatus>) {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  setStatus(patch: Partial<SwitchStatus>) {
    this.status = { ...this.status, ...patch };
    for (const listener of [...this.statusListeners]) listener(this.status);
  }

  /** Deliver one event from `source`. */
  emit(source: SwitchSource, event: SwitchEvent) {
    this.setStatus({ source, last: event, ready: true, error: "" });
    if (event === "HELLO" || event === "PING") return;
    for (const listener of [...this.eventListeners]) listener(event);
  }
}

/** The app-wide hub. */
export const switchHub = new SwitchHub();
