import { AIError, type TranscriptResult } from "../contracts";

/** Recording format sent to the cloud audio model. */
export const RECORDING_MIME = "audio/webm;codecs=opus";

/** Choose a supported audio container on the phone running the board. */
export function recordingMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return;
  return [RECORDING_MIME, "audio/mp4"].find((mime) => MediaRecorder.isTypeSupported(mime));
}

/** Live microphone with a level meter. */
export interface MicrophoneInput {
  stream: MediaStream;
  /** Current RMS level, 0 to 1, from the Web Audio `AnalyserNode`. */
  level(): number;
  /** Stop every track (the browser's microphone indicator turns off) and close the audio graph. */
  close(): void;
}

/** Opens the microphone and an `AnalyserNode` for level detection. */
export async function openMicrophone(): Promise<MicrophoneInput> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Open the app over HTTPS or localhost to use the microphone.");
  }
  let permissionTimer: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  const pending = navigator.mediaDevices.getUserMedia({
    // Gain control would lift the noise floor during silence and confuse segmentation.
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  }).then((stream) => {
    if (expired) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error("Microphone permission arrived after the request ended. Please retry.");
    }
    return stream;
  });
  let stream: MediaStream;
  try {
    stream = await Promise.race([
      pending,
      new Promise<never>((_resolve, reject) => {
        permissionTimer = setTimeout(() => {
          expired = true;
          reject(new Error("Microphone access timed out. Allow microphone permission, then retry."));
        }, 30000);
      }),
    ]);
  } finally { clearTimeout(permissionTimer); }
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        context.resume(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error("Audio did not start. Select Retry question.")), 5000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    if (context.state !== "running") throw new Error("Audio is suspended. Select Record next question again.");
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    const audioContext = context;
    return {
      stream,
      level() {
        if (stream.getAudioTracks().every((track) => track.readyState === "ended")) {
          throw new Error("The microphone disconnected. Reconnect it and retry.");
        }
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (const sample of data) sum += sample * sample;
        return Math.sqrt(sum / data.length);
      },
      close() {
        stream.getTracks().forEach((track) => track.stop());
        void audioContext.close();
      },
    };
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop());
    void context?.close();
    throw err;
  }
}

/** One utterance being captured on a transcription route. */
export interface Capture {
  /** Stop capturing and transcribe. Captured audio is released whatever the outcome. */
  finish(signal: AbortSignal): Promise<TranscriptResult>;
  /** Stop and discard everything captured. */
  cancel(): void;
}

type Transcribe = (audio: Blob, signal: AbortSignal) => Promise<TranscriptResult>;

/**
 * Records one utterance with `MediaRecorder` and sends it to
 * `AIService.transcribe`. Chunks and the assembled blob are dropped after
 * transcription, cancellation or error; nothing is persisted.
 */
export class CloudCapture implements Capture {
  private chunks: Blob[] = [];
  private readonly recorder: MediaRecorder;
  private readonly stopped: Promise<void>;
  private cancelled = false;

  constructor(
    stream: MediaStream,
    private readonly transcribe: Transcribe,
    createRecorder: (stream: MediaStream) => MediaRecorder = (s) =>
      new MediaRecorder(s, { mimeType: recordingMime() }),
  ) {
    this.recorder = createRecorder(stream);
    this.recorder.ondataavailable = (event) => {
      if (event.data.size) this.chunks.push(event.data);
    };
    this.stopped = new Promise((resolve, reject) => {
      this.recorder.onstop = () => resolve();
      this.recorder.onerror = () => reject(new Error("Audio recording failed. Please retry."));
    });
    void this.stopped.catch(() => {});
    this.recorder.start();
  }

  /** Audio chunks still held in memory. Zero once finished or cancelled. */
  get bufferedChunks(): number {
    return this.chunks.length;
  }

  async finish(signal: AbortSignal): Promise<TranscriptResult> {
    const cancel = () => this.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      if (signal.aborted || this.cancelled) throw new AIError("aborted");
      this.stopRecorder();
      await this.stopped;
      if (signal.aborted || this.cancelled) throw new AIError("aborted");
      const mime = this.recorder.mimeType || this.chunks[0]?.type || RECORDING_MIME;
      const audio = new Blob(this.chunks, { type: mime.split(";")[0] });
      this.chunks = [];
      if (!audio.size) throw new Error("No audio was recorded. Check your microphone and retry.");
      return await this.transcribe(audio, signal);
    } finally {
      this.recorder.ondataavailable = null;
      this.chunks = [];
      signal.removeEventListener("abort", cancel);
    }
  }

  cancel(): void {
    this.cancelled = true;
    this.recorder.ondataavailable = null;
    this.stopRecorder();
    this.chunks = [];
  }

  private stopRecorder(): void {
    if (this.recorder.state !== "inactive") this.recorder.stop();
  }
}

interface RecognitionResultList {
  length: number;
  [index: number]: { isFinal: boolean; 0: { transcript: string } };
}

/** The parts of Web Speech `SpeechRecognition` used here (not in TypeScript's DOM lib). */
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  onresult: ((event: { results: RecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
}

export interface RecognitionConstructor {
  new (): Recognition;
  available?(options: { langs: string[]; processLocally: boolean }): Promise<string>;
  install?(options: { langs: string[]; processLocally: boolean }): Promise<boolean>;
}

export function recognitionConstructor(): RecognitionConstructor | undefined {
  const w = globalThis as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const LANG = "en-US";

export type LocalSpeechStatus = "available" | "downloadable" | "downloading" | "unavailable" | "unsupported" | "error";

export async function localSpeechStatus(ctor = recognitionConstructor()): Promise<LocalSpeechStatus> {
  if (!ctor?.available) return "unsupported";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const status = await Promise.race([
      ctor.available({ langs: [LANG], processLocally: true }),
      new Promise<string>((resolve) => { timer = setTimeout(() => resolve("error"), 5000); }),
    ]);
    return status === "available" || status === "downloadable" || status === "downloading" || status === "unavailable"
      ? status : "error";
  } catch {
    return "error";
  } finally {
    clearTimeout(timer);
  }
}

/** Called from an explicit setup selection. Never enables remote recognition. */
export async function installLocalSpeech(ctor = recognitionConstructor()): Promise<LocalSpeechStatus> {
  if (!ctor?.install) return "unsupported";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const installed = await Promise.race([
      ctor.install({ langs: [LANG], processLocally: true }),
      new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), 60000); }),
    ]);
    return installed ? await localSpeechStatus(ctor) : "error";
  } catch {
    return "error";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * True only when the browser confirms on-device English recognition is
 * installed (`available({ processLocally: true })` returns `"available"`).
 * Never triggers a language-pack download.
 */
export async function localSpeechAvailable(
  ctor = recognitionConstructor(),
): Promise<boolean> {
  return (await localSpeechStatus(ctor)) === "available";
}

/** Transcribes one utterance with on-device Web Speech recognition (`processLocally: true`). */
export class LocalCapture implements Capture {
  private readonly recognition: Recognition;
  private readonly done: Promise<string>;
  private finishing = false;
  private cancelled = false;
  private active = false;
  private restart?: ReturnType<typeof setTimeout>;
  private end?: () => void;

  constructor(track: MediaStreamTrack, ctor: RecognitionConstructor) {
    const recognition = new ctor();
    recognition.lang = LANG;
    recognition.processLocally = true;
    recognition.continuous = true;
    recognition.interimResults = false;
    let text = "";
    let completed = "";
    let failure: string | null = null;
    recognition.onresult = ({ results }) => {
      text = Array.from({ length: results.length }, (_, i) => results[i]!)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript)
        .join(" ");
    };
    recognition.onerror = ({ error }) => {
      if (error !== "no-speech" && error !== "aborted") failure = error;
    };
    this.done = new Promise((resolve, reject) => {
      const settle = () => failure
        ? reject(new Error(`Local speech recognition failed (${failure}).`))
        : resolve((completed + " " + text).trim());
      this.end = settle;
      recognition.onend = () => {
        this.active = false;
        if (this.finishing || this.cancelled || failure) { settle(); return; }
        // Browsers can end a continuous recognizer after silence. Keep it ready
        // until segmentation finishes this utterance or the session cancels.
        completed = (completed + " " + text).trim();
        text = "";
        this.restart = setTimeout(() => {
          if (this.finishing || this.cancelled) return;
          try { recognition.start(track); this.active = true; }
          catch { failure = "restart-failed"; settle(); }
        }, 100);
      };
    });
    this.done.catch(() => {}); // Observed in finish(); ignored after cancel.
    this.recognition = recognition;
    recognition.start(track);
    this.active = true;
  }

  async finish(signal: AbortSignal): Promise<TranscriptResult> {
    const started = performance.now();
    if (signal.aborted || this.cancelled) {
      this.cancel();
      throw new AIError("aborted");
    }
    this.finishing = true;
    clearTimeout(this.restart);
    if (this.active) this.recognition.stop();
    else this.end?.();
    const onAbort = () => this.recognition.abort();
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      const text = await this.done;
      if (signal.aborted || this.cancelled) throw new AIError("aborted");
      return { text, route: "local-speech", latencyMs: performance.now() - started };
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  }

  cancel(): void {
    this.cancelled = true;
    clearTimeout(this.restart);
    if (this.active) this.recognition.abort();
    else this.end?.();
  }
}
