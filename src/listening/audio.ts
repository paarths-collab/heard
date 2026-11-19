import type { TranscriptResult } from "../contracts";

/** Recording format sent to the cloud audio model. */
export const RECORDING_MIME = "audio/webm;codecs=opus";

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
  const stream = await navigator.mediaDevices.getUserMedia({
    // Gain control would lift the noise floor during silence and confuse segmentation.
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  });
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop());
    throw err;
  }
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  return {
    stream,
    level() {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const sample of data) sum += sample * sample;
      return Math.sqrt(sum / data.length);
    },
    close() {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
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

  constructor(
    stream: MediaStream,
    private readonly transcribe: Transcribe,
    createRecorder: (stream: MediaStream) => MediaRecorder = (s) =>
      new MediaRecorder(s, { mimeType: RECORDING_MIME }),
  ) {
    this.recorder = createRecorder(stream);
    this.recorder.ondataavailable = (event) => {
      if (event.data.size) this.chunks.push(event.data);
    };
    this.stopped = new Promise((resolve) => {
      this.recorder.onstop = () => resolve();
    });
    this.recorder.start();
  }

  /** Audio chunks still held in memory. Zero once finished or cancelled. */
  get bufferedChunks(): number {
    return this.chunks.length;
  }

  async finish(signal: AbortSignal): Promise<TranscriptResult> {
    this.stopRecorder();
    await this.stopped;
    let audio: Blob | null = new Blob(this.chunks, { type: RECORDING_MIME });
    this.chunks = [];
    try {
      return await this.transcribe(audio, signal);
    } finally {
      audio = null;
    }
  }

  cancel(): void {
    this.stopRecorder();
    this.chunks = [];
    // Late chunks after cancel are dropped too.
    this.recorder.ondataavailable = null;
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
}

export function recognitionConstructor(): RecognitionConstructor | undefined {
  const w = globalThis as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const LANG = "en-US";

/**
 * True only when the browser confirms on-device English recognition is
 * installed (`available({ processLocally: true })` returns `"available"`).
 * Never triggers a language-pack download.
 */
export async function localSpeechAvailable(
  ctor = recognitionConstructor(),
): Promise<boolean> {
  if (!ctor?.available) return false;
  try {
    return (await ctor.available({ langs: [LANG], processLocally: true })) === "available";
  } catch {
    return false;
  }
}

/** Transcribes one utterance with on-device Web Speech recognition (`processLocally: true`). */
export class LocalCapture implements Capture {
  private readonly recognition: Recognition;
  private readonly done: Promise<string>;

  constructor(track: MediaStreamTrack, ctor: RecognitionConstructor) {
    const recognition = new ctor();
    recognition.lang = LANG;
    recognition.processLocally = true;
    recognition.continuous = true;
    recognition.interimResults = false;
    let text = "";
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
      recognition.onend = () =>
        failure ? reject(new Error(`Local speech recognition failed (${failure}).`)) : resolve(text.trim());
    });
    this.done.catch(() => {}); // Observed in finish(); ignored after cancel.
    this.recognition = recognition;
    recognition.start(track);
  }

  async finish(signal: AbortSignal): Promise<TranscriptResult> {
    const started = performance.now();
    this.recognition.stop();
    const onAbort = () => this.recognition.abort();
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      const text = await this.done;
      return { text, route: "local-speech", latencyMs: performance.now() - started };
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  }

  cancel(): void {
    this.recognition.abort();
  }
}
