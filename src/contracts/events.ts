import type { AITask, InferenceSource, SuggestionOrigin } from "./ai";
import type { Listener, Unsubscribe } from "./common";
import type { InputMethod } from "./selection";

/**
 * Metrics events (spec §9 "Tracking inference", A13). Never carry prompt
 * text, transcripts or phrase text.
 */
export type AppEvent =
  | {
      /** A text generation request finished. */
      type: "ai-request";
      /** Which task ran. */
      task: AITask;
      /** Actual inference source; `null` when the request failed before one was known. */
      source: InferenceSource | null;
      /** Request duration. */
      latencyMs: number;
      /** Whether the request produced valid suggestions. */
      ok: boolean;
    }
  | {
      /** A transcription request finished. */
      type: "audio-transcription";
      /** Route used. */
      route: "local-speech" | "cloud-audio";
      /** Request duration. */
      latencyMs: number;
      /** Whether a transcript was produced. */
      ok: boolean;
    }
  | {
      /** Selected text was spoken. */
      type: "phrase-spoken";
      /** Where the spoken text came from. */
      origin: SuggestionOrigin;
    }
  | {
      /** The selection controller activated a target. */
      type: "selection";
      /** Input method that confirmed it. */
      method: InputMethod;
    }
  | {
      /** A message was spoken; `selections` counts the selections it took. */
      type: "message-completed";
      /** Number of confirmed selections since the previous message. */
      selections: number;
    };

/** Discriminant values of {@link AppEvent}. */
export type AppEventType = AppEvent["type"];

/** In-app publish/subscribe channel for {@link AppEvent}s. */
export interface EventBus {
  /** Deliver `event` synchronously to every subscriber. */
  emit(event: AppEvent): void;
  /** Receive every future event. */
  subscribe(listener: Listener<AppEvent>): Unsubscribe;
}
