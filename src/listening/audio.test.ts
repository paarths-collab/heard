import { describe, expect, it, vi } from "vitest";
import { AIError, type TranscriptResult } from "../contracts";
import {
  CloudCapture,
  LocalCapture,
  localSpeechAvailable,
  RECORDING_MIME,
  type Recognition,
  type RecognitionConstructor,
} from "./audio";

/** Minimal MediaRecorder stand-in that emits one chunk on stop. */
class FakeRecorder {
  state: "inactive" | "recording" = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    queueMicrotask(() => {
      this.ondataavailable?.({ data: new Blob(["audio"], { type: RECORDING_MIME }) });
      this.onstop?.();
    });
  }
}

function capture(transcribe: (blob: Blob) => Promise<TranscriptResult>) {
  const recorder = new FakeRecorder();
  const c = new CloudCapture(
    {} as MediaStream,
    transcribe,
    () => recorder as unknown as MediaRecorder,
  );
  return { c, recorder };
}

const okResult = (): Promise<TranscriptResult> =>
  Promise.resolve({ text: "Tea?", route: "cloud-audio", latencyMs: 5 });

describe("CloudCapture", () => {
  it("sends one opus webm blob and drops audio after transcription", async () => {
    const transcribe = vi.fn((blob: Blob) => {
      expect(blob.type).toBe(RECORDING_MIME);
      expect(blob.size).toBe(5);
      return okResult();
    });
    const { c, recorder } = capture(transcribe);
    expect(recorder.state).toBe("recording");
    const result = await c.finish(new AbortController().signal);
    expect(result.text).toBe("Tea?");
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(c.bufferedChunks).toBe(0);
    expect(recorder.state).toBe("inactive");
  });

  it("drops audio after a transcription error", async () => {
    const { c } = capture(() => Promise.reject(new AIError("network")));
    await expect(c.finish(new AbortController().signal)).rejects.toThrow(AIError);
    expect(c.bufferedChunks).toBe(0);
  });

  it("drops audio on cancel, including chunks that arrive late", async () => {
    const transcribe = vi.fn(okResult);
    const { c, recorder } = capture(transcribe);
    c.cancel();
    await Promise.resolve();
    expect(recorder.state).toBe("inactive");
    expect(c.bufferedChunks).toBe(0);
    expect(transcribe).not.toHaveBeenCalled();
  });
});

class FakeRecognition implements Recognition {
  static last: FakeRecognition;
  static availability = "available";
  static available = vi.fn(async () => FakeRecognition.availability);
  lang = "";
  continuous = false;
  interimResults = true;
  processLocally = false;
  onresult: Recognition["onresult"] = null;
  onerror: Recognition["onerror"] = null;
  onend: Recognition["onend"] = null;
  track?: MediaStreamTrack;
  constructor() {
    FakeRecognition.last = this;
  }
  start(track?: MediaStreamTrack) {
    this.track = track;
  }
  stop() {
    this.onresult?.({
      results: { length: 1, 0: { isFinal: true, 0: { transcript: " Sam, tea? " } } },
    });
    this.onend?.();
  }
  abort() {
    this.onerror?.({ error: "aborted" });
    this.onend?.();
  }
}

describe("local speech", () => {
  it("is available only when on-device recognition reports available", async () => {
    const ctor = FakeRecognition as unknown as RecognitionConstructor;
    expect(await localSpeechAvailable(ctor)).toBe(true);
    expect(FakeRecognition.available).toHaveBeenCalledWith({
      langs: ["en-US"],
      processLocally: true,
    });
    FakeRecognition.availability = "downloadable";
    expect(await localSpeechAvailable(ctor)).toBe(false);
    FakeRecognition.availability = "available";
    expect(await localSpeechAvailable(undefined)).toBe(false);
  });

  it("recognises on the microphone track with processLocally", async () => {
    const track = {} as MediaStreamTrack;
    const c = new LocalCapture(track, FakeRecognition as unknown as RecognitionConstructor);
    const rec = FakeRecognition.last;
    expect(rec.processLocally).toBe(true);
    expect(rec.track).toBe(track);
    const result = await c.finish(new AbortController().signal);
    expect(result).toMatchObject({ text: "Sam, tea?", route: "local-speech" });
  });
});
