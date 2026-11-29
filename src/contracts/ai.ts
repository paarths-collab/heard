import type { Listener, Unsubscribe } from "./common";

/**
 * User-facing AI mode (spec §9). `private` is the default and never sends
 * text or audio to the cloud.
 */
export type PrivacyMode = "private" | "smartHybrid" | "cloudEnhanced";

/** Separate, explicit cloud consents (spec §9, §13). Both default to false. */
export interface Consent {
  /** Text may be sent to the cloud model. */
  cloudText: boolean;
  /** Recorded audio may be sent to the cloud model for transcription. */
  cloudAudio: boolean;
}

/** Where a model response was actually produced, from Firebase's `inferenceSource`. */
export type InferenceSource = "ON_DEVICE" | "IN_CLOUD";

/** Where a suggestion shown to the user came from. Deterministic retrieval is labelled separately from AI. */
export type SuggestionOrigin =
  "device-ai" | "cloud-ai" | "saved-phrase" | "history";

/** A candidate reply displayed to the Communicator. */
export interface Suggestion {
  /** Text shown and, only after selection, spoken. */
  text: string;
  /** Source label shown as a badge. */
  origin: SuggestionOrigin;
  /** Generation time for AI suggestions. */
  latencyMs?: number;
  /** Number of confirmed past selections, when retrieved locally. */
  selectionCount?: number;
}

/** Input to reply generation (spec §8). Callers enforce the size limits. */
export interface ReplyContext {
  /** The question being answered. */
  question: string;
  /** At most 3 recent conversation utterances, oldest first. */
  recentUtterances: string[];
  /** Approved phrase texts; the AI service keeps at most 5 relevant ones for the prompt. */
  phrases: string[];
  /** At most 3 replies the user previously selected. */
  selectedHistory: string[];
  /** Reply language. Only English is supported. */
  language: "en";
  /**
   * Compressed context memory, rebuilt on this device after every use. The AI
   * gateway decides per route whether it may be included.
   */
  memory?: ContextMemory;
}

/**
 * A short summary of everything Heard has learned about the person, built by
 * rules (never by a model) from replies they chose and notes they confirmed.
 * The same summary goes to the device and the cloud model, so switching
 * routes does not lose context.
 */
export interface ContextMemory {
  /** When it was rebuilt, milliseconds since the Unix epoch. */
  builtAt: number;
  /** Replies chosen more than once, most used and most recent first. */
  favourites: { text: string; count: number }[];
  /** Confirmed preferences, in the person's words. */
  preferences: string[];
  /** Confirmed routines, in the person's words. */
  routines: string[];
  /** Words that come up most in questions the person answered. */
  topics: string[];
  /** Size of the full memory it was compressed from. */
  source: { chosenReplies: number; notes: number };
}

/** Input to abbreviation expansion (spec §5). */
export interface AbbreviationContext {
  /** At most 3 recent conversation utterances, oldest first. */
  recentUtterances: string[];
  /** At most 5 relevant approved phrase texts. */
  phrases: string[];
  /** Expansion language. Only English is supported. */
  language: "en";
}

/** Result of a text generation call. */
export interface AIResult {
  /** Up to 4 validated, de-duplicated candidates. */
  suggestions: string[];
  /** Actual source reported by Firebase, attached by the app, not the model. */
  inferenceSource: InferenceSource;
  /** Wall-clock time of the request. */
  latencyMs: number;
}

/** Result of transcribing one utterance. */
export interface TranscriptResult {
  /** Transcribed text. */
  text: string;
  /** Browser speech recognition or cloud audio model. */
  route: "local-speech" | "cloud-audio";
  /** Wall-clock time of the request. */
  latencyMs: number;
}

/** Readiness of the on-device model. */
export type LocalModelStatus =
  | "unknown"
  | "unavailable"
  | "downloadable"
  | "downloading"
  | "available"
  | "error";

/** AI task names used in metrics. */
export type AITask = "replies" | "abbreviation" | "next-word";

/** Machine-readable reason an AI call failed. */
export type AIErrorKind =
  | "model-unavailable"
  | "network"
  /** The cloud refused the request (for example App Check or project setup), while online. */
  | "cloud-unavailable"
  | "consent-required"
  | "invalid-output"
  | "aborted"
  | "unknown";

/** Error thrown by every {@link AIService} method. */
export class AIError extends Error {
  /** Why the call failed; drives the UI state shown (spec §3 UI states). */
  readonly kind: AIErrorKind;

  /**
   * @param kind Failure category.
   * @param message Developer-facing detail. Never include prompt text.
   * @param options Standard `Error` options, for example `{ cause }`.
   */
  constructor(kind: AIErrorKind, message?: string, options?: ErrorOptions) {
    super(message ?? kind, options);
    this.name = "AIError";
    this.kind = kind;
  }
}

/**
 * The only entry point to Firebase AI Logic (implemented in `src/ai/`).
 * Applies privacy mode and consent before every call. Never speaks.
 */
export interface AIService {
  /** Current on-device model status. */
  readonly status: LocalModelStatus;
  /** Receive the status now and after every change. */
  onStatusChange(listener: Listener<LocalModelStatus>): Unsubscribe;
  /**
   * Download and prepare the on-device model. Must be started by a user
   * action. `onProgress` receives 0 to 1.
   */
  initializeLocalModel(
    onProgress?: (fraction: number) => void,
  ): Promise<LocalModelStatus>;
  /** Generate up to 4 reply candidates. Rejects with {@link AIError}. */
  generateReplies(ctx: ReplyContext, signal?: AbortSignal): Promise<AIResult>;
  /** Suggest individual words for the reply being composed to a heard question. */
  predictNextWords(question: string, draft: string, signal?: AbortSignal): Promise<AIResult>;
  /** Expand initials such as `iwgtb` into up to 4 sentences. Rejects with {@link AIError}. */
  expandAbbreviation(
    abbreviation: string,
    ctx: AbbreviationContext,
    signal?: AbortSignal,
  ): Promise<AIResult>;
  /**
   * Transcribe one short recording. Requires cloud audio consent for the
   * cloud route. Rejects with {@link AIError}.
   */
  transcribe(audio: Blob, signal?: AbortSignal): Promise<TranscriptResult>;
}
