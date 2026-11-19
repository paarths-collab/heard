import type { Listener, Unsubscribe } from "../common";
import type { SpeechService, VoiceInfo } from "../speech";
import { Emitter } from "./emitter";

/** The single voice reported by {@link FakeSpeechService}. */
export const FAKE_VOICE: VoiceInfo = {
  id: "fake-voice",
  name: "Fake voice",
  lang: "en-US",
  localService: true,
  offlineVerified: false,
};

/** Silent {@link SpeechService} that records what would have been spoken. */
export class FakeSpeechService implements SpeechService {
  /** Every text passed to `speak` or `repeatLast`, in order. */
  readonly spoken: string[] = [];

  private speaking = false;
  private lastText: string | null = null;
  private readonly emitter = new Emitter<boolean>();

  /** Returns {@link FAKE_VOICE}. */
  async voices(): Promise<VoiceInfo[]> {
    return [FAKE_VOICE];
  }

  /** Logs `text`, toggles speaking state and resolves on the next tick. */
  async speak(text: string): Promise<void> {
    this.spoken.push(text);
    this.lastText = text;
    this.setSpeaking(true);
    await Promise.resolve();
    this.setSpeaking(false);
  }

  /** Ends speaking state immediately. */
  stop(): void {
    this.setSpeaking(false);
  }

  /** Speaks the last text again, if any. */
  async repeatLast(): Promise<void> {
    if (this.lastText !== null) await this.speak(this.lastText);
  }

  /** {@inheritDoc SpeechService.isSpeaking} */
  isSpeaking(): boolean {
    return this.speaking;
  }

  /** {@inheritDoc SpeechService.onSpeakingChange} */
  onSpeakingChange(listener: Listener<boolean>): Unsubscribe {
    return this.emitter.add(listener);
  }

  /** True for {@link FAKE_VOICE}, false otherwise. Nothing is played. */
  async verifyOfflineVoice(voiceId: string): Promise<boolean> {
    return voiceId === FAKE_VOICE.id;
  }

  private setSpeaking(value: boolean): void {
    if (this.speaking === value) return;
    this.speaking = value;
    this.emitter.emit(value);
  }
}
