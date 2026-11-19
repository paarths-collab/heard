import type { Listener, Unsubscribe } from "./common";

/** A text-to-speech voice available in the browser. */
export interface VoiceInfo {
  /** Stable ID (the browser's `voiceURI`). */
  id: string;
  /** Display name. */
  name: string;
  /** BCP 47 language tag. */
  lang: string;
  /** Browser reports the voice as local (`localService`). Not proof of offline use. */
  localService: boolean;
  /** True only after a real offline playback test succeeded (spec §10). */
  offlineVerified: boolean;
}

/** Options for one utterance. */
export interface SpeakOptions {
  /** Voice to use; defaults to the preferred voice. */
  voiceId?: string;
  /** Speaking rate, 1 is normal. */
  rate?: number;
}

/**
 * Speech output. Call {@link speak} only for text the Communicator selected
 * through the `SelectionController`; never because generation finished.
 */
export interface SpeechService {
  /** Voices currently available. */
  voices(): Promise<VoiceInfo[]>;
  /** Speak `text`, interrupting anything already speaking. Resolves when playback ends. */
  speak(text: string, options?: SpeakOptions): Promise<void>;
  /** Stop speaking immediately. */
  stop(): void;
  /** Speak the last spoken text again. Resolves immediately if nothing was spoken. */
  repeatLast(): Promise<void>;
  /** True while audio is playing. */
  isSpeaking(): boolean;
  /** Receive speaking state changes (listening pauses while speaking). */
  onSpeakingChange(listener: Listener<boolean>): Unsubscribe;
  /**
   * Speak a short test phrase with the voice and report whether playback
   * succeeded. Run while offline to mark a voice offline-ready.
   */
  verifyOfflineVoice(voiceId: string): Promise<boolean>;
}
