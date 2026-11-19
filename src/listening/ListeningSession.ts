import { AIError, type LocalPreferences, type Services, type TranscriptResult } from "../contracts";
import type { Listener, Unsubscribe } from "../contracts/common";
import {
  CloudCapture,
  LocalCapture,
  localSpeechAvailable,
  openMicrophone,
  recognitionConstructor,
  RECORDING_MIME,
  type Capture,
  type MicrophoneInput,
} from "./audio";
import { isAddressed } from "./names";
import { Segmenter, type SegmentEvent, type SegmenterOptions } from "./segmenter";

export type ListeningStatus =
  "off" | "calibrating" | "listening" | "recording" | "transcribing" | "error";

export type TranscriptionRoute = TranscriptResult["route"];

/** Automatic segmentation, or one utterance per Record Next Question. */
export type ListeningMode = "auto" | "manual";

export interface ListeningState {
  status: ListeningStatus;
  mode: ListeningMode;
  route: TranscriptionRoute | null;
  /** Latest transcript of this session. */
  latestQuestion: string | null;
  /** The latest transcript contained the Communicator's name or an alias. */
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
  /** `MediaRecorder` can produce `audio/webm;codecs=opus`. */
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
    typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(RECORDING_MIME),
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
  if (await deps.localSpeechAvailable()) return { route: "local-speech" };
  const noLocal = "on-device speech recognition is not available on this device";
  if (prefs.privacyMode === "private") {
    return { reason: `Private mode never sends audio to the cloud, and ${noLocal}.` };
  }
  if (!prefs.consent.cloudAudio) {
    return { reason: `Cloud audio consent is off, and ${noLocal}.` };
  }
  if (!deps.recorderSupported()) {
    return { reason: "This browser cannot record audio for cloud transcription." };
  }
  return { route: "cloud-audio" };
}

function errorText(err: unknown): string {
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
  private input: MicrophoneInput | null = null;
  private segmenter: Segmenter | null = null;
  private capture: Capture | null = null;
  private transcription: AbortController | null = null;
  private cleanups: (() => void)[] = [];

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
    const segmenter = this.segmenter;
    if (!this.active) return this.start("manual");
    if (segmenter) {
      segmenter.autoStart = false;
      segmenter.arm();
    }
    this.set({ mode: "manual", waitingForQuestion: true });
    return Promise.resolve();
  }

  /** Start a session. No-op if one is already active. */
  async start(mode: ListeningMode): Promise<void> {
    if (this.active) return;
    const generation = ++this.generation;
    this.state = { ...OFF_STATE, status: "calibrating", mode, waitingForQuestion: mode === "manual" };
    this.notify();
    const prefs = await this.services.preferences.get();
    const choice = await chooseRoute(prefs, this.deps);
    if (generation !== this.generation) return;
    if ("reason" in choice) {
      this.set({ status: "error", waitingForQuestion: false, message: `Transcription unavailable: ${choice.reason}` });
      return;
    }
    let input: MicrophoneInput;
    try {
      input = await this.deps.openMicrophone();
    } catch (err) {
      if (generation !== this.generation) return;
      const denied = err instanceof Error && err.name === "NotAllowedError";
      this.set({
        status: "error",
        waitingForQuestion: false,
        message: denied ? "Microphone permission was denied." : "The microphone could not be opened.",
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
    this.set({ route: choice.route });

    const limit = setTimeout(
      () => this.stop("Listening stopped: session time limit reached."),
      sessionLimitMs(prefs.listeningSessionMinutes),
    );
    const sampler = setInterval(() => {
      if (this.transcription) return; // One utterance at a time.
      this.handle(segmenter.push(input.level(), this.deps.now()));
    }, this.deps.sampleMs);
    const unsubscribe = this.services.speech.onSpeakingChange((speaking) =>
      this.setSpeaking(speaking),
    );
    this.cleanups = [() => clearTimeout(limit), () => clearInterval(sampler), unsubscribe];
    if (this.services.speech.isSpeaking()) this.setSpeaking(true);
  }

  /** End the session: release the microphone, drop audio, clear the conversation. */
  stop(message: string | null = null): void {
    this.generation++;
    this.cleanups.forEach((cleanup) => cleanup());
    this.cleanups = [];
    this.capture?.cancel();
    this.capture = null;
    this.transcription?.abort();
    this.transcription = null;
    this.input?.close();
    this.input = null;
    this.segmenter = null;
    this.services.conversation.clear();
    this.state = { ...OFF_STATE, message };
    this.notify();
  }

  private setSpeaking(speaking: boolean): void {
    const segmenter = this.segmenter;
    if (!segmenter) return;
    if (speaking) this.handle(segmenter.pause());
    else segmenter.resume();
    this.set({ paused: speaking });
  }

  private handle(events: SegmentEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case "calibrated":
          this.set({ status: "listening" });
          break;
        case "start":
          this.beginCapture();
          break;
        case "discard":
          this.capture?.cancel();
          this.capture = null;
          if (this.state.status === "recording") this.set({ status: "listening" });
          break;
        case "end":
          void this.transcribe();
          break;
      }
    }
  }

  private beginCapture(): void {
    const input = this.input;
    const route = this.state.route;
    if (!input || !route) return;
    try {
      this.capture = this.deps.createCapture(route, input, this.services);
      this.set({ status: "recording", message: null });
    } catch (err) {
      this.set({ message: `Could not record: ${errorText(err)}.` });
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
    try {
      const result = await capture.finish(controller.signal);
      if (generation !== this.generation) return;
      if (route === "local-speech") this.emit(result.latencyMs, true);
      const text = result.text.trim();
      if (text) {
        const prefs = await this.services.preferences.get();
        if (generation !== this.generation) return;
        const addressed = isAddressed(text, [prefs.displayName, ...prefs.nameAliases]);
        this.services.conversation.addUtterance(text, addressed);
        this.set({ latestQuestion: text, latestAddressed: addressed, message: null });
      } else {
        this.set({ message: "Nothing was heard clearly." });
      }
    } catch (err) {
      if (generation !== this.generation || controller.signal.aborted) return;
      // The AI service already records cloud transcription metrics.
      if (route === "local-speech") this.emit(performance.now() - started, false);
      this.set({ message: `Could not transcribe: ${errorText(err)}.` });
    } finally {
      if (generation === this.generation) {
        this.transcription = null;
        this.set({ status: "listening" });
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
