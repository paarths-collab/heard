import type { Listener, Unsubscribe } from "../common";
import type { ConversationState, ConversationStore } from "../conversation";
import { Emitter } from "./emitter";

const EMPTY: ConversationState = { lastQuestion: null, recent: [] };

/** {@link ConversationStore} keeping the last three utterances in memory. */
export class InMemoryConversationStore implements ConversationStore {
  private state: ConversationState = EMPTY;
  private readonly emitter = new Emitter<ConversationState>();

  /** {@inheritDoc ConversationStore.getState} */
  getState(): ConversationState {
    return this.state;
  }

  /** {@inheritDoc ConversationStore.addUtterance} */
  addUtterance(text: string, addressed: boolean): void {
    const utterance = { text, addressed, at: Date.now() };
    this.set({
      lastQuestion: utterance,
      recent: [...this.state.recent, utterance].slice(-3),
    });
  }

  /** {@inheritDoc ConversationStore.clear} */
  clear(): void {
    this.set(EMPTY);
  }

  /** {@inheritDoc ConversationStore.subscribe} */
  subscribe(listener: Listener<ConversationState>): Unsubscribe {
    return this.emitter.add(listener);
  }

  private set(state: ConversationState): void {
    this.state = state;
    this.emitter.emit(state);
  }
}
