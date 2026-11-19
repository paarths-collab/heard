import type { FirebaseApp } from "firebase/app";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  Schema,
  type AI,
  type EnhancedGenerateContentResponse,
  type GenerativeModel,
  type HybridParams,
  type OnDeviceParams,
  type Part,
} from "firebase/ai";
import {
  matchesInitials,
  normalize,
  relevantForPrompt,
  validateSuggestions,
} from "../communication/predict";
import {
  AIError,
  type AbbreviationContext,
  type AIErrorKind,
  type AIResult,
  type AIService,
  type AITask,
  type InferenceSource,
  type LocalModelStatus,
  type ReplyContext,
  type TranscriptResult,
} from "../contracts/ai";
import type { Listener, Unsubscribe } from "../contracts/common";
import type { Services } from "../contracts/services";
import type { LocalPreferences } from "../contracts/storage";
import { appCheckReady } from "../firebase/client";
import { parseFastPath, parseSuggestions } from "./parse";
import { assertAllowed, type AbbreviationRouting, type GatedTask } from "./policy";
import {
  abbreviationPrompt,
  FAST_PATH_PROMPT,
  MAX_REPLY_WORDS,
  replyPrompt,
  SUGGESTIONS_JSON_SCHEMA,
  TRANSCRIBE_PROMPT,
} from "./prompts";

/** Default cloud model (A6). */
export const DEFAULT_CLOUD_MODEL = "gemini-4-hydrogen";

/** Services the AI gateway reads. */
export type AIServiceDeps = Pick<Services, "preferences" | "events">;

export interface FirebaseAIServiceOptions {
  /** Resolves with the app once App Check is installed. Default: T06 `appCheckReady`. */
  ready?: () => Promise<FirebaseApp>;
  /** Cloud model name. Default `VITE_CLOUD_MODEL` or {@link DEFAULT_CLOUD_MODEL}. */
  cloudModel?: string;
  /** Smart Hybrid abbreviation routing (T02 gate, default device first). */
  abbreviationRouting?: AbbreviationRouting;
  /** Enables the optional A14 single-call fast path. Default false. */
  fastPath?: boolean;
}

const LOCAL_STATUSES: readonly LocalModelStatus[] = [
  "unavailable",
  "downloadable",
  "downloading",
  "available",
];

function onDeviceParams(): OnDeviceParams {
  return {
    createOptions: {
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    },
    promptOptions: { responseConstraint: SUGGESTIONS_JSON_SCHEMA },
  };
}

function sourceOf(
  response: EnhancedGenerateContentResponse,
): InferenceSource | null {
  if (response.inferenceSource === "on_device") return "ON_DEVICE";
  if (response.inferenceSource === "in_cloud") return "IN_CLOUD";
  return null;
}

function responseText(response: EnhancedGenerateContentResponse): string {
  try {
    return response.text();
  } catch {
    return ""; // Blocked or empty candidate: treated as invalid output.
  }
}

/** Maps SDK, network and abort errors to {@link AIErrorKind}. Never includes prompt text. */
export function toAIError(err: unknown, signal?: AbortSignal): AIError {
  if (err instanceof AIError) return err;
  if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
    return new AIError("aborted", "Request aborted.", { cause: err });
  }
  const code = (err as { code?: unknown } | null)?.code;
  const kinds: Record<string, AIErrorKind> = {
    "fetch-error": "network",
    "api-not-enabled": "model-unavailable",
    unsupported: "model-unavailable",
    "parse-failed": "invalid-output",
  };
  let kind: AIErrorKind = (typeof code === "string" && kinds[code]) || "unknown";
  if (kind === "unknown" && (err instanceof TypeError || navigator.onLine === false)) {
    kind = "network";
  }
  return new AIError(kind, `Firebase AI request failed (${String(code ?? "no code")}).`, {
    cause: err,
  });
}

function abortable<T>(pending: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return pending;
  if (signal.aborted) return Promise.reject(new AIError("aborted"));
  pending.catch(() => {}); // A late rejection after abort is ignored.
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new AIError("aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the recording."));
    reader.readAsDataURL(blob);
  });
}

/** Puts candidates that match approved phrases or past selections first (spec §8 step 6). */
function rank(candidates: string[], personal: readonly string[]): string[] {
  const known = new Set(personal.map(normalize));
  const isKnown = (text: string) => (known.has(normalize(text)) ? 0 : 1);
  return [...candidates].sort((a, b) => isKnown(a) - isKnown(b)).slice(0, 4);
}

/**
 * The only module that talks to Firebase AI Logic. Every generation call
 * passes through {@link assertAllowed} with the current privacy mode and
 * consent. Never speaks.
 */
export class FirebaseAIService implements AIService {
  private currentStatus: LocalModelStatus = "unknown";
  private readonly listeners = new Set<Listener<LocalModelStatus>>();
  private ai?: Promise<AI>;
  private readonly textModels = new Map<InferenceMode, GenerativeModel>();
  private audioModel?: GenerativeModel;
  private readonly ready: () => Promise<FirebaseApp>;
  private readonly cloudModel: string;
  private readonly abbreviationRouting: AbbreviationRouting;
  private readonly fastPath: boolean;

  /** @param deps Lazy accessor for preferences and the event bus. */
  constructor(
    private readonly deps: () => AIServiceDeps,
    options: FirebaseAIServiceOptions = {},
  ) {
    this.ready = options.ready ?? (() => appCheckReady.then((appCheck) => appCheck.app));
    this.cloudModel =
      options.cloudModel || import.meta.env.VITE_CLOUD_MODEL || DEFAULT_CLOUD_MODEL;
    this.abbreviationRouting = options.abbreviationRouting ?? "device-first";
    this.fastPath = options.fastPath ?? false;
    void this.refreshStatus();
  }

  get status(): LocalModelStatus {
    return this.currentStatus;
  }

  onStatusChange(listener: Listener<LocalModelStatus>): Unsubscribe {
    listener(this.currentStatus);
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Re-reads the Chrome Prompt API availability. Makes no network request. */
  async refreshStatus(): Promise<LocalModelStatus> {
    const api = (
      globalThis as { LanguageModel?: { availability(o?: object): Promise<string> } }
    ).LanguageModel;
    let next: LocalModelStatus = "unavailable";
    if (api) {
      try {
        const value = await api.availability(onDeviceParams().createOptions);
        next = LOCAL_STATUSES.find((s) => s === value) ?? "unknown";
      } catch {
        next = "error";
      }
    }
    this.setStatus(next);
    return next;
  }

  /**
   * Downloads and prepares the on-device model. Call from a user gesture
   * (button press or key press); Chrome rejects a download without one.
   */
  async initializeLocalModel(onProgress?: (fraction: number) => void): Promise<LocalModelStatus> {
    this.setStatus("downloading");
    try {
      const model = await this.textModel(InferenceMode.ONLY_ON_DEVICE);
      await model.initializeDeviceModel(onProgress);
      onProgress?.(1);
      return await this.refreshStatus();
    } catch (err) {
      this.setStatus(toAIError(err).kind === "model-unavailable" ? "unavailable" : "error");
      return this.currentStatus;
    }
  }

  generateReplies(ctx: ReplyContext, signal?: AbortSignal): Promise<AIResult> {
    const personal = [
      ...relevantForPrompt(ctx.question, ctx.phrases, 5),
      ...relevantForPrompt(ctx.question, ctx.selectedHistory, 3),
    ];
    return this.generate(
      "replies",
      (userName) =>
        replyPrompt(ctx.question, {
          userName,
          recentUtterances: ctx.recentUtterances.slice(-3),
          personal,
        }),
      (raw) => rank(validateSuggestions(raw, { maxWords: MAX_REPLY_WORDS }), personal),
      signal,
    );
  }

  expandAbbreviation(
    abbreviation: string,
    ctx: AbbreviationContext,
    signal?: AbortSignal,
  ): Promise<AIResult> {
    const abbr = abbreviation.trim().toLowerCase();
    const recent = ctx.recentUtterances.slice(-3);
    const personal = relevantForPrompt(recent.join(" "), ctx.phrases, 5);
    return this.generate(
      "abbreviation",
      (userName): string => {
        if (!/^[\p{L}\p{N}]+$/u.test(abbr)) {
          throw new AIError("invalid-output", "Abbreviation must be letters or digits.");
        }
        return abbreviationPrompt(abbr, { userName, recentUtterances: recent, personal });
      },
      (raw) =>
        rank(
          validateSuggestions(raw).filter((s) => matchesInitials(s, abbr, { allowTypo: true })),
          personal,
        ),
      signal,
    );
  }

  async transcribe(audio: Blob, signal?: AbortSignal): Promise<TranscriptResult> {
    const started = performance.now();
    try {
      const response = await this.audioRequest("transcription", audio, TRANSCRIBE_PROMPT, signal);
      const result: TranscriptResult = {
        text: responseText(response).trim(),
        route: "cloud-audio",
        latencyMs: performance.now() - started,
      };
      this.emitTranscription(result.latencyMs, true);
      return result;
    } catch (err) {
      throw this.failTranscription(err, started, signal);
    }
  }

  /**
   * Optional A14 fast path: one cloud audio request returns the transcript
   * and reply candidates. Needs the `fastPath` option and both consents.
   */
  async transcribeWithReplies(
    audio: Blob,
    signal?: AbortSignal,
  ): Promise<{ transcript: TranscriptResult; replies: AIResult }> {
    const started = performance.now();
    try {
      if (!this.fastPath) throw new AIError("consent-required", "The A14 fast path is disabled.");
      const response = await this.audioRequest("fast-path", audio, FAST_PATH_PROMPT, signal);
      const source = sourceOf(response);
      const parsed = parseFastPath(responseText(response));
      const suggestions = validateSuggestions(parsed?.suggestions ?? [], {
        maxWords: MAX_REPLY_WORDS,
      }).slice(0, 4);
      if (!parsed || !suggestions.length || source !== "IN_CLOUD") {
        throw new AIError("invalid-output");
      }
      const latencyMs = performance.now() - started;
      this.emitTranscription(latencyMs, true);
      this.deps().events.emit({ type: "ai-request", task: "replies", source: "IN_CLOUD", latencyMs, ok: true });
      return {
        transcript: { text: parsed.transcript, route: "cloud-audio", latencyMs },
        replies: { suggestions, inferenceSource: "IN_CLOUD", latencyMs },
      };
    } catch (err) {
      throw this.failTranscription(err, started, signal);
    }
  }

  private setStatus(next: LocalModelStatus): void {
    if (next === this.currentStatus) return;
    this.currentStatus = next;
    for (const listener of this.listeners) listener(next);
  }

  private getAIInstance(): Promise<AI> {
    this.ai ??= this.ready().then(
      (app) => getAI(app, { backend: new GoogleAIBackend() }),
      (cause: unknown) => {
        this.ai = undefined;
        throw new AIError("model-unavailable", "Firebase is not configured.", { cause });
      },
    );
    return this.ai;
  }

  private async textModel(mode: InferenceMode): Promise<GenerativeModel> {
    const ai = await this.getAIInstance();
    let model = this.textModels.get(mode);
    if (!model) {
      const params: HybridParams = { mode, onDeviceParams: onDeviceParams() };
      // An on-device-only model gets no cloud parameters at all.
      if (mode !== InferenceMode.ONLY_ON_DEVICE) {
        params.inCloudParams = {
          model: this.cloudModel,
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: Schema.object({
              properties: { suggestions: Schema.array({ items: Schema.string() }) },
            }),
            temperature: 0.4,
          },
        };
      }
      model = getGenerativeModel(ai, params);
      this.textModels.set(mode, model);
    }
    return model;
  }

  private async generate(
    task: AITask,
    buildPrompt: (userName: string) => string,
    validate: (raw: string[]) => string[],
    signal?: AbortSignal,
  ): Promise<AIResult> {
    const started = performance.now();
    let source: InferenceSource | null = null;
    try {
      if (signal?.aborted) throw new AIError("aborted");
      // One retry on invalid output, then AIError("invalid-output").
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const prefs = await this.deps().preferences.get();
        const mode = assertAllowed(task, prefs.privacyMode, prefs.consent, this.abbreviationRouting);
        const model = await this.textModel(mode);
        const latest = await this.deps().preferences.get();
        if (mode !== assertAllowed(task, latest.privacyMode, latest.consent, this.abbreviationRouting)) {
          throw new AIError("consent-required", "Privacy settings changed before the request.");
        }
        if (signal?.aborted) throw new AIError("aborted");
        const prompt = buildPrompt(latest.displayName.trim());
        const { response } = await abortable(model.generateContent(prompt, { signal }), signal);
        source = sourceOf(response);
        const suggestions = validate(parseSuggestions(responseText(response)));
        if (suggestions.length) {
          if (!source) throw new AIError("invalid-output", "The response did not identify the inference source.");
          const result = { suggestions, inferenceSource: source, latencyMs: performance.now() - started };
          this.deps().events.emit({ type: "ai-request", task, source, latencyMs: result.latencyMs, ok: true });
          return result;
        }
      }
      throw new AIError("invalid-output", "No valid suggestions after one retry.");
    } catch (err) {
      const error = toAIError(err, signal);
      // Aborted requests are stale, not completed; spec §9 records only completions.
      if (error.kind !== "aborted") {
        this.deps().events.emit({
          type: "ai-request",
          task,
          source,
          latencyMs: performance.now() - started,
          ok: false,
        });
      }
      throw error;
    }
  }

  /** Sends audio to the separate cloud-only instance (A5). Never the hybrid model. */
  private async audioRequest(
    task: Extract<GatedTask, "transcription" | "fast-path">,
    audio: Blob,
    prompt: string,
    signal?: AbortSignal,
  ): Promise<EnhancedGenerateContentResponse> {
    if (signal?.aborted) throw new AIError("aborted");
    const prefs: LocalPreferences = await this.deps().preferences.get();
    assertAllowed(task, prefs.privacyMode, prefs.consent);
    const ai = await this.getAIInstance();
    const data = await blobToBase64(audio);
    const latest = await this.deps().preferences.get();
    assertAllowed(task, latest.privacyMode, latest.consent);
    if (signal?.aborted) throw new AIError("aborted");
    // Created only after cloud audio consent has been confirmed above.
    this.audioModel ??= getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: this.cloudModel },
    });
    const parts: Part[] = [
      { type: "text", text: prompt },
      { type: "inlineData", inlineData: { mimeType: audio.type || "audio/webm", data } },
    ];
    const { response } = await abortable(this.audioModel.generateContent(parts, { signal }), signal);
    return response;
  }

  private emitTranscription(latencyMs: number, ok: boolean): void {
    this.deps().events.emit({ type: "audio-transcription", route: "cloud-audio", latencyMs, ok });
  }

  private failTranscription(err: unknown, started: number, signal?: AbortSignal): AIError {
    const error = toAIError(err, signal);
    if (error.kind !== "aborted") this.emitTranscription(performance.now() - started, false);
    return error;
  }
}
