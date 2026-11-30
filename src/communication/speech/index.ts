import type {
  AppEvent,
  Listener,
  Services,
  SpeakOptions,
  SpeechService,
  VoiceInfo,
} from "../../contracts";
import { speechChunks } from "./chunks";

type SpokenEvent = Extract<AppEvent, { type: "phrase-spoken" }>;

export interface PlaybackOptions extends SpeakOptions {
  pitch?: number;
  volume?: number;
  origin?: SpokenEvent["origin"];
}

const offlineSample = "This is a test of my offline voice.";

async function englishVoices(
  synth: SpeechSynthesis,
  signal?: AbortSignal,
): Promise<SpeechSynthesisVoice[]> {
  let voices = synth.getVoices();
  if (!voices.length) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        synth.removeEventListener("voiceschanged", changed);
        signal?.removeEventListener("abort", finish);
        resolve();
      };
      const changed = () => {
        if (synth.getVoices().length) finish();
      };
      const timer = setTimeout(finish, 2000);
      synth.addEventListener("voiceschanged", changed);
      signal?.addEventListener("abort", finish, { once: true });
      changed();
    });
    voices = synth.getVoices();
  }
  return voices
    .filter((voice) => /^en(?:[-_]|$)/i.test(voice.lang))
    .sort(
      (a, b) =>
        Number(b.localService) - Number(a.localService) ||
        Number(b.default) - Number(a.default),
    );
}

function setting(value: number | undefined, min: number, max: number): number {
  return value !== undefined && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : 1;
}

export class BrowserSpeechService implements SpeechService {
  private active?: AbortController;
  private speaking = false;
  private last?: { text: string; options: PlaybackOptions };
  private listeners = new Set<Listener<boolean>>();
  private verified = new Set<string>();

  constructor(
    private readonly services: () => Pick<Services, "preferences" | "events">,
  ) {}

  async voices(): Promise<VoiceInfo[]> {
    const synth = globalThis.speechSynthesis;
    if (!synth) return [];
    return (await englishVoices(synth)).map((voice) => ({
      id: voice.voiceURI,
      name: voice.name,
      lang: voice.lang,
      localService: voice.localService,
      offlineVerified: voice.localService && this.verified.has(voice.voiceURI),
    }));
  }

  async speak(text: string, options: PlaybackOptions = {}): Promise<void> {
    await this.play(text, options, false);
  }

  stop(): void {
    if (!this.active) return;
    const current = this.active;
    this.active = undefined;
    current.abort();
    globalThis.speechSynthesis?.cancel();
    this.setSpeaking(false);
  }

  async repeatLast(): Promise<void> {
    if (this.last) await this.speak(this.last.text, this.last.options);
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  onSpeakingChange(listener: Listener<boolean>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async verifyOfflineVoice(voiceId: string): Promise<boolean> {
    try {
      const offline = !navigator.onLine;
      await this.play(offlineSample, { voiceId }, true);
      if (offline && !navigator.onLine) this.verified.add(voiceId);
      return true;
    } catch {
      this.verified.delete(voiceId);
      return false;
    }
  }

  private setSpeaking(value: boolean): void {
    if (this.speaking === value) return;
    this.speaking = value;
    for (const listener of this.listeners) listener(value);
  }

  private async play(
    text: string,
    options: PlaybackOptions,
    probe: boolean,
  ): Promise<void> {
    this.stop();
    const chunks = speechChunks(text);
    if (!chunks.length) return;
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      throw new Error("Speech synthesis is unavailable.");
    }

    const request = new AbortController();
    this.active = request;
    try {
      const [voices, prefs] = await Promise.all([
        englishVoices(synth, request.signal),
        this.services().preferences.get(),
      ]);
      request.signal.throwIfAborted();
      const voiceId = options.voiceId ?? prefs.voiceId;
      const localVoice = voices.find((item) => item.localService);
      const offline = navigator.onLine === false;
      const requireLocal = probe || offline || prefs.privacyMode === "private";
      let voice =
        voiceId == null
          ? localVoice
          : voices.find((item) => item.voiceURI === voiceId);
      // An old saved preference can be missing or can point to an online voice
      // after a mode change. Keep ordinary phrase playback available locally.
      if (!probe && (options.voiceId == null || offline) && (!voice || (requireLocal && !voice.localService))) {
        voice = localVoice ?? voice;
      }
      if (!voice)
        throw new Error("The requested English voice is unavailable.");
      if (!voice.localService && requireLocal) {
        throw new Error("A local speech voice is required.");
      }

      for (const chunk of chunks) {
        request.signal.throwIfAborted();
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.rate = setting(options.rate, 0.1, 10);
        utterance.pitch = setting(options.pitch, 0, 2);
        utterance.volume = setting(options.volume, 0, 1);
        await this.playUtterance(synth, utterance, request.signal, probe);
      }
      request.signal.throwIfAborted();
      if (!probe) {
        const { origin, ...repeatOptions } = options;
        this.last = { text, options: repeatOptions };
        if (origin !== undefined)
          this.services().events.emit({ type: "phrase-spoken", origin });
      }
    } finally {
      if (this.active === request) {
        this.active = undefined;
        this.setSpeaking(false);
      }
    }
  }

  private playUtterance(
    synth: SpeechSynthesis,
    utterance: SpeechSynthesisUtterance,
    signal: AbortSignal,
    probe: boolean,
  ): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: () => void;
    return new Promise<void>((resolve, reject) => {
      let started = false;
      onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: true });
      utterance.onstart = () => {
        if (signal.aborted) return;
        started = true;
        this.setSpeaking(true);
        clearTimeout(timer);
        // Some browser voices omit onend. Release the microphone pause on failure.
        timer = setTimeout(expired, probe ? 15000 : Math.max(30000, utterance.text.length * 250 / utterance.rate));
      };
      utterance.onend = () => {
        if (probe && !started)
          reject(new Error("Voice test ended without starting."));
        else resolve();
      };
      utterance.onerror = (event) =>
        reject(new Error(`Speech synthesis failed: ${event.error}`));
      const expired = () => {
        reject(new Error("Speech playback timed out. Select the phrase again or choose another voice in Settings."));
        synth.cancel();
      };
      timer = setTimeout(expired, 15000);
      synth.speak(utterance);
    }).finally(() => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
    });
  }
}
