import { describe, expect, it, vi } from "vitest";
import { AIError, type TranscriptResult } from "../contracts";
import {
  CloudCapture,
  LocalCapture,
  localSpeechAvailable,
  recordingMime,
  openMicrophone,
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
      expect(blob.type).toBe("audio/webm");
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

it("uses MP4 on a phone recorder offering only that container", async () => {
  vi.stubGlobal("MediaRecorder", { isTypeSupported: (type: string) => type === "audio/mp4" });
  try {
    expect(recordingMime()).toBe("audio/mp4");
    const recorder = Object.assign(new FakeRecorder(), { mimeType: "audio/mp4" });
    const transcribe = vi.fn(okResult);
    const capture = new CloudCapture({} as MediaStream, transcribe, () => recorder as unknown as MediaRecorder);
    await capture.finish(new AbortController().signal);
    expect(transcribe).toHaveBeenCalledWith(expect.objectContaining({ type: "audio/mp4" }), expect.any(AbortSignal));
  } finally {
    vi.unstubAllGlobals();
  }
});

it("never transcribes a recording cancelled while its final chunk is pending", async () => {
  const transcribe = vi.fn(okResult);
  const { c } = capture(transcribe);
  const controller = new AbortController();
  const result = c.finish(controller.signal);
  controller.abort();
  await expect(result).rejects.toMatchObject({kind: "aborted"});
  expect(c.bufferedChunks).toBe(0);
  expect(transcribe).not.toHaveBeenCalled();
});

it("reports a recorder failure and releases its chunks", async () => {
  const { c, recorder } = capture(vi.fn(okResult));
  (recorder as unknown as MediaRecorder).onerror?.(new ErrorEvent("error"));
  await expect(c.finish(new AbortController().signal)).rejects.toThrow("Audio recording failed");
  expect(c.bufferedChunks).toBe(0);
});

it("resumes audio before reading microphone levels and releases tracks when setup fails", async () => {
  const track = {stop: vi.fn(), readyState: "live"};
  const stream = {getTracks: () => [track], getAudioTracks: () => [track]};
  const resume = vi.fn(async () => {});
  const close = vi.fn(async () => {});
  vi.stubGlobal("navigator", {mediaDevices: {getUserMedia: async () => stream}});
  vi.stubGlobal("AudioContext", class {
    state = "running";
    resume = resume;
    close = close;
    createAnalyser() { throw new Error("Audio setup failed"); }
  });
  try {
    await expect(openMicrophone()).rejects.toThrow("Audio setup failed");
    expect(resume).toHaveBeenCalledOnce();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("distinguishes downloadable speech from unsupported and failed checks", async () => {
  const { localSpeechStatus, installLocalSpeech } = await import("./audio");
  const ctor = FakeRecognition as unknown as RecognitionConstructor;
  const available = vi.spyOn(ctor, "available");
  available.mockResolvedValue("downloadable");
  expect(await localSpeechStatus(ctor)).toBe("downloadable");
  expect(await installLocalSpeech(class {} as RecognitionConstructor)).toBe("unsupported");
  available.mockRejectedValue(new Error("policy"));
  expect(await localSpeechStatus(ctor)).toBe("error");
  available.mockRestore();
});

it("installs only the local language pack and checks readiness afterward", async () => {
  const { installLocalSpeech } = await import("./audio");
  class DownloadableRecognition extends FakeRecognition {
    static available = vi.fn(async () => "available");
    static install = vi.fn(async () => true);
  }
  expect(await installLocalSpeech(DownloadableRecognition)).toBe("available");
  expect(DownloadableRecognition.install).toHaveBeenCalledWith({ langs: ["en-US"], processLocally: true });
  DownloadableRecognition.install.mockResolvedValue(false);
  expect(await installLocalSpeech(DownloadableRecognition)).toBe("error");
});

it("times out a stalled local readiness check instead of leaving recording stuck", async () => {
  const { localSpeechStatus } = await import("./audio");
  vi.useFakeTimers();
  try {
    class StalledRecognition extends FakeRecognition {
      static available = vi.fn(() => new Promise<string>(() => {}));
    }
    const pending = localSpeechStatus(StalledRecognition);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await pending).toBe("error");
  } finally { vi.useRealTimers(); }
});

it("bounds a pending microphone permission request and closes a late stream", async () => {
  vi.useFakeTimers();
  let resolve!: (stream: MediaStream) => void;
  const stop = vi.fn();
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => new Promise<MediaStream>((done) => { resolve = done; }) } });
  try {
    const pending = expect(openMicrophone()).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(30000);
    await pending;
    resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await Promise.resolve();
    expect(stop).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

it("restarts local recognition after idle silence and stops restarting after cancellation", async () => {
  vi.useFakeTimers();
  try {
    const capture = new LocalCapture({} as MediaStreamTrack, FakeRecognition);
    const recognition = FakeRecognition.last;
    const start = vi.spyOn(recognition, "start");
    recognition.onend?.();
    await vi.advanceTimersByTimeAsync(100);
    expect(start).toHaveBeenCalledOnce();
    recognition.onend?.();
    capture.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    expect(start).toHaveBeenCalledOnce();
    await expect(capture.finish(new AbortController().signal)).rejects.toMatchObject({kind:"aborted"});
  } finally { vi.useRealTimers(); }
});
