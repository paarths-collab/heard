import {
  AIError,
  type AbbreviationContext,
  type AIErrorKind,
  type AIResult,
  type AIService,
  type InferenceSource,
  type LocalModelStatus,
  type ReplyContext,
  type TranscriptResult,
} from "../ai";
import type { Listener, Unsubscribe } from "../common";
import { Emitter } from "./emitter";

/** Options for {@link FakeAIService}. */
export interface FakeAIServiceOptions {
  /** Replies returned by `generateReplies`. */
  replies?: string[];
  /** Sentences returned by `expandAbbreviation`, keyed by abbreviation. */
  expansions?: Record<string, string[]>;
  /** Text returned by `transcribe`. */
  transcript?: string;
  /** Artificial delay for every call, in milliseconds. Default 0. */
  delayMs?: number;
  /** When set, every call rejects with an {@link AIError} of this kind. */
  failWith?: AIErrorKind | null;
  /** Initial local model status. Default `"available"`. */
  status?: LocalModelStatus;
}

/** Default canned replies. */
export const FAKE_REPLIES = [
  "Yes, please.",
  "No, thank you.",
  "Maybe later.",
  "I'm not sure.",
];

/**
 * Deterministic, network-free {@link AIService} for screens and tests.
 * Results alternate between `ON_DEVICE` and `IN_CLOUD`, starting on device.
 */
export class FakeAIService implements AIService {
  /** Replies returned by `generateReplies`. */
  replies: string[];
  /** Expansions returned by `expandAbbreviation`. */
  expansions: Record<string, string[]>;
  /** Text returned by `transcribe`. */
  transcript: string;
  /** Artificial delay per call. */
  delayMs: number;
  /** Failure injected into every call, or `null`. */
  failWith: AIErrorKind | null;
  /** Number of calls made to each method, for assertions. */
  readonly calls = { replies: 0, abbreviation: 0, transcribe: 0 };

  private currentStatus: LocalModelStatus;
  private nextSource: InferenceSource = "ON_DEVICE";
  private readonly statusEmitter = new Emitter<LocalModelStatus>();

  /** @param options Canned data, delay and failure injection. */
  constructor(options: FakeAIServiceOptions = {}) {
    this.replies = options.replies ?? FAKE_REPLIES;
    this.expansions = options.expansions ?? {
      iwgtb: ["I want to go to bed."],
    };
    this.transcript = options.transcript ?? "Would you like some tea?";
    this.delayMs = options.delayMs ?? 0;
    this.failWith = options.failWith ?? null;
    this.currentStatus = options.status ?? "available";
  }

  /** Current fake model status. */
  get status(): LocalModelStatus {
    return this.currentStatus;
  }

  /** Change the model status and notify listeners. */
  setStatus(status: LocalModelStatus): void {
    this.currentStatus = status;
    this.statusEmitter.emit(status);
  }

  /** {@inheritDoc AIService.onStatusChange} */
  onStatusChange(listener: Listener<LocalModelStatus>): Unsubscribe {
    listener(this.currentStatus);
    return this.statusEmitter.add(listener);
  }

  /** Reports progress 0 then 1 and becomes `"available"`. */
  async initializeLocalModel(
    onProgress?: (fraction: number) => void,
  ): Promise<LocalModelStatus> {
    onProgress?.(0);
    await this.wait();
    onProgress?.(1);
    this.setStatus("available");
    return this.currentStatus;
  }

  /** Returns up to four canned replies. */
  async generateReplies(
    _ctx: ReplyContext,
    signal?: AbortSignal,
  ): Promise<AIResult> {
    this.calls.replies += 1;
    return this.result(this.replies, signal);
  }

  async predictNextWords(_question: string, _draft: string, signal?: AbortSignal) {
    return this.result([], signal);
  }

  /** Returns canned expansions for `abbreviation`, or none. */
  async expandAbbreviation(
    abbreviation: string,
    _ctx: AbbreviationContext,
    signal?: AbortSignal,
  ): Promise<AIResult> {
    this.calls.abbreviation += 1;
    return this.result(
      this.expansions[abbreviation.toLowerCase()] ?? [],
      signal,
    );
  }

  /** Returns the canned transcript via the `cloud-audio` route. */
  async transcribe(
    _audio: Blob,
    signal?: AbortSignal,
  ): Promise<TranscriptResult> {
    this.calls.transcribe += 1;
    const started = Date.now();
    await this.run(signal);
    return {
      text: this.transcript,
      route: "cloud-audio",
      latencyMs: Date.now() - started,
    };
  }

  private async result(
    suggestions: string[],
    signal?: AbortSignal,
  ): Promise<AIResult> {
    const started = Date.now();
    await this.run(signal);
    const inferenceSource = this.nextSource;
    this.nextSource =
      inferenceSource === "ON_DEVICE" ? "IN_CLOUD" : "ON_DEVICE";
    return {
      suggestions: suggestions.slice(0, 4),
      inferenceSource,
      latencyMs: Date.now() - started,
    };
  }

  private async run(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw new AIError("aborted");
    await this.wait(signal);
    if (this.failWith) throw new AIError(this.failWith);
  }

  private wait(signal?: AbortSignal): Promise<void> {
    if (this.delayMs <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, this.delayMs);
      const onAbort = () => {
        clearTimeout(timer);
        reject(new AIError("aborted"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }
}
