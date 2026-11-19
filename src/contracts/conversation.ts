import type { Listener, Unsubscribe } from "./common";

/** One transcribed utterance from someone in the room. */
export interface Utterance {
  /** Transcribed text. */
  text: string;
  /** The Communicator's name or an alias was detected (not proof of speaker identity). */
  addressed: boolean;
  /** Time received, milliseconds since the Unix epoch. */
  at: number;
}

/** In-memory conversation state for the current listening session. */
export interface ConversationState {
  /** Most recent utterance, addressed or not; target of "Reply to Last Question". */
  lastQuestion: Utterance | null;
  /** At most 3 most recent utterances, oldest first. */
  recent: Utterance[];
}

/**
 * Session-only conversation memory. Never persisted or sent to cloud
 * storage; cleared when the listening session ends (spec §8).
 */
export interface ConversationStore {
  /** Current state snapshot. */
  getState(): ConversationState;
  /** Add a transcribed utterance. */
  addUtterance(text: string, addressed: boolean): void;
  /** Forget everything. */
  clear(): void;
  /** Receive the state after every change. */
  subscribe(listener: Listener<ConversationState>): Unsubscribe;
}
