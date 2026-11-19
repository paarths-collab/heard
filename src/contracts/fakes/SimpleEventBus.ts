import type { Listener, Unsubscribe } from "../common";
import type { AppEvent, EventBus } from "../events";
import { Emitter } from "./emitter";

/** Synchronous in-memory {@link EventBus}. Usable as the real implementation. */
export class SimpleEventBus implements EventBus {
  private readonly emitter = new Emitter<AppEvent>();

  /** {@inheritDoc EventBus.emit} */
  emit(event: AppEvent): void {
    this.emitter.emit(event);
  }

  /** {@inheritDoc EventBus.subscribe} */
  subscribe(listener: Listener<AppEvent>): Unsubscribe {
    return this.emitter.add(listener);
  }
}
