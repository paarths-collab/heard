import { AIError, type LocalPreferences, type Services, type TranscriptResult } from "../contracts";
import type { Listener, Unsubscribe } from "../contracts/common";
import {
  CloudCapture,
  LocalCapture,
  localSpeechAvailable,
  openMicrophone,
  recognitionConstructor,
  recordingMime,
  type Capture,
  type MicrophoneInput,
} from "./audio";
import { Segmenter, type SegmentEvent, type SegmenterOptions } from "./segmenter";

export type ListeningStatus =
  "off" | "writing" | "opening" | "calibrating" | "listening" | "recording" | "transcribing" | "error";

export type TranscriptionRoute = TranscriptResult["route"];

/** Automatic segmentation, or one utterance per Record Next Question. */
export type ListeningMode = "auto" | "manual";

export interface ListeningState {
  status: ListeningStatus;
  /** Current microphone level, scaled for the visible meter. */
  level: number;
  mode: ListeningMode;
  route: TranscriptionRoute | null;
  /** Latest transcript of this session. */
  latestQuestion: string | null;
  /** The latest transcript was accepted as a prompt in this explicit session. */
  latestAddressed: boolean;
  /** Manual mode: waiting for the requested utterance. */
  waitingForQuestion: boolean;
  /** Capture is paused because the device is speaking. */
  paused: boolean;
  /** User-facing notice: why transcription is unavailable, an error, or why the session ended. */
  message: string | null;
}

export const OFF_STATE: ListeningState = Object.freeze({
  status: "off",
  level: 0,
  mode: "auto",
  route: null,
  latestQuestion: null,
  latestAddressed: false,
  waitingForQuestion: false,
  paused: false,
  message: null,
});

export type ListeningServices = Pick<
  Services,
  "ai" | "speech" | "conversation" | "preferences" | "events"
>;

/** Browser hooks, replaceable in tests. */
export interface ListeningDeps {
  openMicrophone(): Promise<MicrophoneInput>;
  /** On-device speech recognition is installed and usable on this device. */
  localSpeechAvailable(): Promise<boolean>;
  /** The browser can produce a supported audio recording format. */
  recorderSupported(): boolean;
  createCapture(route: TranscriptionRoute, input: MicrophoneInput, services: ListeningServices): Capture;
  now(): number;
  /** Level sampling interval. */
  sampleMs: number;
  segmenter?: Partial<SegmenterOptions>;
}

export const browserListeningDeps: ListeningDeps = {
  openMicrophone,
  localSpeechAvailable: () => localSpeechAvailable(),
  recorderSupported: () =>
    Boolean(recordingMime()),
  createCapture(route, input, services) {
    const ctor = recognitionConstructor();
    const track = input.stream.getAudioTracks()[0];
    if (route === "local-speech") {
      if (!ctor || !track) throw new Error("Local speech recognition is not available.");
      return new LocalCapture(track, ctor);
    }
    return new CloudCapture(input.stream, (audio, signal) => services.ai.transcribe(audio, signal));
  },
  now: () => Date.now(),
  sampleMs: 50,
};

/** Clamp the A11 session length preference to 1–30 minutes. */
export function sessionLimitMs(minutes: number): number {
  const safe = Number.isFinite(minutes) ? minutes : 2;
  return Math.min(30, Math.max(1, safe)) * 60_000;
}

/** Picks the transcription route, or explains why there is none (requirement 7). */
export async function chooseRoute(
  prefs: LocalPreferences,
  deps: Pick<ListeningDeps, "localSpeechAvailable" | "recorderSupported">,
): Promise<{ route: TranscriptionRoute } | { reason: string }> {
  if (prefs.privacyMode === "cloudEnhanced" && prefs.consent.cloudAudio) {
    return deps.recorderSupported()
      ? { route: "cloud-audio" }
      : { reason: "This browser cannot record audio for cloud transcription." };
  }
  if (await deps.localSpeechAvailable()) return { route: "local-speech" };
  const noLocal = "on-device speech recognition is not available on this device";
  if (prefs.privacyMode === "private") {
    return { reason: `Private mode never sends audio to the cloud, and ${noLocal}.` };
  }
  if (!prefs.consent.cloudAudio) {
    return { reason: `Cloud audio consent is off, and ${noLocal}. Enable Cloud audio in Settings → Privacy to use transcription.` };
  }
  if (!deps.recorderSupported()) {
    return { reason: "This browser cannot record audio for cloud transcription." };
  }
  return { route: "cloud-audio" };
}

function errorText(err: unknown): string {
  // Inspect codes and causes to classify the failure, never display SDK request bodies.
  let cause = err;
  for (let depth = 0; depth < 4 && cause instanceof Error; depth++) {
    const code = (cause as Error & { code?: string }).code ?? "";
    if (/appcheck|app-check|401|403|permission.denied|unauthenticated/i.test(code + " " + cause.message)) {
      return "Firebase rejected the request. Check this browser's App Check registration and project access, then retry";
    }
    cause = cause.cause;
  }
  if (err instanceof AIError) {
    const text: Record<string, string> = {
      network: "no network connection",
      "consent-required": "cloud audio consent is off",
      "model-unavailable": "the cloud model is unavailable",
    };
    return text[err.kind] ?? "the transcript could not be produced";
  }
  return err instanceof Error ? err.message : "unknown error";
}

/**
 * A visible, consented listening session (spec §7, A11). Owns the
 * microphone, segments speech, transcribes one utterance at a time and
 * feeds the {@link ConversationStore}. Never stores audio.
 */
export class ListeningSession {
  private state: ListeningState = OFF_STATE;
  private readonly listeners = new Set<Listener<ListeningState>>();
  private generation = 0;
  private readyDeadline?: ReturnType<typeof setTimeout>;
  private deadline?: ReturnType<typeof setTimeout>;
  private input: MicrophoneInput | null = null;
  private segmenter: Segmenter | null = null;
  private capture: Capture | null = null;
  private transcription: AbortController | null = null;
  private commandPauses = 0;
  private cleanups: (() => void)[] = [];
  /** Recent questions transcribed by Cloud audio, kept in memory only. */
  private readonly cloudHeard: string[] = [];

  constructor(
    private readonly services: ListeningServices,
    private readonly deps: ListeningDeps = browserListeningDeps,
  ) {}

  getState(): ListeningState {
    return this.state;
  }

  subscribe(listener: Listener<ListeningState>): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** True from start until stop, including calibration and transcription. */
  get active(): boolean {
    return this.state.status !== "off" && this.state.status !== "error";
  }

  /** Start listening, or toggle off when already active (the Home Listening tile). */
  toggle(): Promise<void> {
    if (this.state.status === "writing") {
      this.state = { ...this.state, status: "off" };
      return this.start("auto");
    }
    if (this.active) {
      this.stop();
      return Promise.resolve();
    }
    return this.start("auto");
  }

  /**
   * Record Next Question: records exactly one utterance. Starts a manual
   * session when off; switches a running session to manual mode.
   */
  recordNext(): Promise<void> {
    if (this.state.status === "writing") this.stop();
    if (["opening", "calibrating", "recording", "transcribing"].includes(this.state.status)) return Promise.resolve();
    const segmenter = this.segmenter;
    if (!this.active) return this.start("manual");
    if (segmenter) {
      segmenter.autoStart = false;
      segmenter.arm();
    }
    this.services.conversation.clear();
    this.set({ mode: "manual", waitingForQuestion: true, message: null, latestQuestion: null, latestAddressed: false });
    this.prepareQuestion();
    return Promise.resolve();
  }

  /** Start a session. No-op if one is already active. */
  async start(mode: ListeningMode): Promise<void> {
    if (this.active) return;
    const generation = ++this.generation;
    this.state = { ...OFF_STATE, status: "opening", mode, waitingForQuestion: mode === "manual" };
    this.notify();
    let prefs: LocalPreferences;
    let choice: Awaited<ReturnType<typeof chooseRoute>>;
    let input: MicrophoneInput;
    try {
      prefs = await this.services.preferences.get();
      choice = await chooseRoute(prefs, this.deps);
      if (generation !== this.generation) return;
      if ("reason" in choice) {
        this.set({ status: "error", waitingForQuestion: false, message: `Transcription unavailable: ${choice.reason}` });
        return;
      }
      input = await this.deps.openMicrophone();
    } catch (err) {
      if (generation !== this.generation) return;
      const name = err instanceof Error ? err.name : "";
      const messages: Record<string, string> = {
        NotAllowedError: "Microphone access is blocked. Allow it in Chrome's site settings, then retry.",
        NotFoundError: "No microphone was found. Connect a microphone and retry.",
        NotReadableError: "The microphone is busy or unavailable. Close other recording apps and retry.",
      };
      this.set({
        status: "error", waitingForQuestion: false,
        message: messages[name] ?? errorText(err),
      });
      return;
    }
    if (generation !== this.generation) {
      input.close();
      return;
    }
    this.input = input;
    const segmenter = new Segmenter(mode === "auto", this.deps.segmenter);
    if (mode === "manual") segmenter.arm();
    this.segmenter = segmenter;
    this.set({ route: choice.route, status: "calibrating" });

    this.deadline = setTimeout(
      () => this.stop("Listening stopped: session time limit reached."),
      sessionLimitMs(prefs.listeningSessionMinutes),
    );
    const sampler = setInterval(() => {
      if (this.transcription) return; // One utterance at a time.
      try {
        const level = input.level();
        const meter = Math.min(100, Math.round(level * 500));
        if (meter !== this.state.level) this.set({ level: meter });
        this.handle(segmenter.push(level, this.deps.now()));
      } catch (err) {
        const message = errorText(err);
        this.stop(message);
        this.set({ status: "error" });
      }
    }, this.deps.sampleMs);
    const unsubscribe = this.services.speech.onSpeakingChange((speaking) =>
      this.setPaused(speaking || this.commandPauses > 0),
    );
    this.cleanups = [() => clearInterval(sampler), unsubscribe];
    this.setPaused(this.services.speech.isSpeaking() || this.commandPauses > 0);
  }

  /** End the session: release the microphone, drop audio, clear the conversation. */
  stop(message: string | null = null): void {
    clearTimeout(this.deadline);
    this.deadline = undefined;
    this.releaseCapture();
    this.services.conversation.clear();
    this.state = { ...OFF_STATE, message };
    this.notify();
  }

  /** Keep only the text of the current, time-limited conversation while composing a reply. */
  pauseForWriting() {
    if (!this.active || !this.state.latestQuestion || this.state.status === "writing") return;
    this.releaseCapture();
    this.set({status:"writing", route:null, paused:false, waitingForQuestion:false});
  }

  /** The question text was transcribed by Cloud audio, so it left this device. */
  heardByCloud(text: string): boolean {
    return this.cloudHeard.includes(text.trim());
  }

  private releaseCapture() {
    this.generation++;
    this.commandPauses = 0;
    clearTimeout(this.readyDeadline);
    this.cleanups.forEach((cleanup) => cleanup());
    this.cleanups = [];
    this.capture?.cancel();
    this.capture = null;
    this.transcription?.abort();
    this.transcription = null;
    this.input?.close();
    this.input = null;
    this.segmenter = null;
  }

  /** Pause capture for a helper command while retaining the question and deadline. */
  pauseForCommand(): () => void {
    const generation = this.generation;
    this.commandPauses++;
    this.setPaused(true);
    let released = false;
    return () => {
      if (released || generation !== this.generation) return;
      released = true;
      this.commandPauses--;
      this.setPaused(this.services.speech.isSpeaking() || this.commandPauses > 0);
    };
  }

  private setPaused(paused: boolean): void {
    const segmenter = this.segmenter;
    if (!segmenter || this.state.paused === paused) return;
    this.set({ paused });
    if (paused) {
      this.capture?.cancel();
      this.capture = null;
      clearTimeout(this.readyDeadline);
      this.handle(segmenter.pause());
    } else {
      segmenter.resume();
      this.prepareQuestion();
    }
  }

  private handle(events: SegmentEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case "calibrated":
          this.set({ status: "listening" });
          this.prepareQuestion();
          break;
        case "start":
          clearTimeout(this.readyDeadline);
          this.beginCapture();
          break;
        case "discard":
          this.capture?.cancel();
          this.capture = null;
          clearTimeout(this.readyDeadline);
          if (this.state.status === "recording") this.set({ status: "listening" });
          if (!this.state.paused) {
            this.prepareQuestion();
          }
          break;
        case "end":
          void this.transcribe();
          break;
      }
    }
  }

  /** Start before the ready cue so the first spoken word is already captured. */
  private prepareQuestion(): void {
    const armedManual = this.state.mode === "manual" && this.state.waitingForQuestion;
    const continuousLocal = this.state.mode === "auto" && this.state.route === "local-speech";
    if ((!armedManual && !continuousLocal) || this.state.paused ||
        this.segmenter?.state !== "idle" || !this.input || !this.state.route) return;
    try {
      this.capture ??= this.deps.createCapture(this.state.route, this.input, this.services);
      clearTimeout(this.readyDeadline);
      // Keep local recognition ready before the speaker's first syllable.
      // Cloud recordings still begin only after sound detection.
      if (continuousLocal) return;
      this.readyDeadline = setTimeout(() => {
        this.capture?.cancel();
        this.capture = null;
        this.stop("No speech was detected. Check the microphone meter and select Retry question.");
      }, 12000);
    } catch (err) {
      this.stop(errorText(err));
      this.set({ status: "error" });
    }
  }

  private beginCapture(): void {
    const input = this.input;
    const route = this.state.route;
    if (!input || !route) return;
    try {
      this.capture ??= this.deps.createCapture(route, input, this.services);
      this.set({ status: "recording", message: null });
    } catch (err) {
      this.stop(`Could not record: ${errorText(err)}.`);
      this.set({ status: "error" });
    }
  }

  private async transcribe(): Promise<void> {
    const capture = this.capture;
    const route = this.state.route;
    this.capture = null;
    if (!capture || !route) return;
    const generation = this.generation;
    const controller = new AbortController();
    this.transcription = controller;
    this.set({ status: "transcribing", waitingForQuestion: false });
    const started = performance.now();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);
    const onAbort = () => capture.cancel();
    controller.signal.addEventListener("abort", onAbort, { once: true });
    let rejectAborted: () => void = () => {};
    try {
      const aborted = new Promise<never>((_resolve, reject) => {
        rejectAborted = () => reject(new AIError("aborted"));
        controller.signal.addEventListener("abort", rejectAborted, { once: true });
      });
      const result = await Promise.race([capture.finish(controller.signal), aborted]);
      if (generation !== this.generation) return;
      if (route === "local-speech") this.emit(result.latencyMs, true);
      const text = result.text.trim();
      if (text) {
        if (controller.signal.aborted) return;
        // Starting a conversation or requesting one recording is explicit intent
        // to answer the speaker. Natural speech does not need a wake name.
        if (route === "cloud-audio") {
          this.cloudHeard.push(text);
          if (this.cloudHeard.length > 10) this.cloudHeard.shift();
        }
        this.services.conversation.addUtterance(text, true);
        this.set({ latestQuestion: text, latestAddressed: true, message: null });
      } else {
        this.set({ message: "Nothing was heard clearly." });
      }
    } catch (err) {
      if (generation !== this.generation || (controller.signal.aborted && !timedOut)) return;
      // The AI service already records cloud transcription metrics.
      if (route === "local-speech") this.emit(performance.now() - started, false);
      this.set({ message: timedOut
        ? "Transcription took too long. Check your connection and select Retry question."
        : `Could not transcribe: ${errorText(err)}.` });
    } finally {
      clearTimeout(timeout);
      controller.signal.removeEventListener("abort", onAbort);
      controller.signal.removeEventListener("abort", rejectAborted);
      capture.cancel();
      if (generation === this.generation) {
        this.transcription = null;
        this.set({ status: "listening" });
        this.prepareQuestion();
      }
    }
  }

  private emit(latencyMs: number, ok: boolean): void {
    this.services.events.emit({ type: "audio-transcription", route: "local-speech", latencyMs, ok });
  }

  private set(patch: Partial<ListeningState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.state);
  }
}
