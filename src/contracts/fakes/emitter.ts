import type { Listener, Unsubscribe } from "../common";

/** Minimal listener set shared by the fakes. */
export class Emitter<T> {
  private readonly listeners = new Set<Listener<T>>();

  /** Add a listener; returns a function that removes it. */
  add(listener: Listener<T>): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Call every listener with `value`. */
  emit(value: T): void {
    for (const listener of [...this.listeners]) listener(value);
  }
}
