import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalPreferences, TranscriptResult } from "../contracts";
import {
  FakeAIService,
  FakeSpeechService,
  InMemoryConversationStore,
  InMemoryPreferencesRepo,
  SimpleEventBus,
} from "../contracts/fakes";
import type { Capture, MicrophoneInput } from "./audio";
import {
  chooseRoute,
  ListeningSession,
  sessionLimitMs,
  type ListeningDeps,
  type TranscriptionRoute,
} from "./ListeningSession";

const QUIET = 0.01;
const LOUD = 0.3;

class FakeCapture implements Capture {
  cancelled = false;
  finished = false;
  constructor(
    readonly route: TranscriptionRoute,
    private readonly result: () => Promise<TranscriptResult>,
  ) {}
  finish(): Promise<TranscriptResult> {
    this.finished = true;
    return this.result();
  }
  cancel(): void {
    this.cancelled = true;
  }
}

function setup(
  prefs: Partial<LocalPreferences> = {},
  options: {
    local?: boolean;
    text?: string;
    fail?: boolean;
    result?: () => Promise<TranscriptResult>;
  } = {},
) {
  const mic = { level: QUIET, closed: 0 };
  const input: MicrophoneInput = {
    stream: {} as MediaStream,
    level: () => mic.level,
    close: () => void mic.closed++,
  };
  const captures: FakeCapture[] = [];
  const services = {
    ai: new FakeAIService(),
    speech: new FakeSpeechService(),
    conversation: new InMemoryConversationStore(),
    preferences: new InMemoryPreferencesRepo({
      privacyMode: "smartHybrid",
      consent: { cloudText: false, cloudAudio: true },
      displayName: "Sam",
      ...prefs,
    }),
    events: new SimpleEventBus(),
  };
  const openMicrophone = vi.fn(async () => input);
  const deps: ListeningDeps = {
    openMicrophone,
    localSpeechAvailable: async () => options.local ?? false,
    recorderSupported: () => true,
    createCapture: (route) => {
      const capture = new FakeCapture(route, options.result ?? (() =>
        options.fail
          ? Promise.reject(new Error("boom"))
          : Promise.resolve({ text: options.text ?? "Sam, would you like tea?", route, latencyMs: 10 })),
      );
      captures.push(capture);
      return capture;
    },
    now: () => Date.now(),
    sampleMs: 50,
  };
  const session = new ListeningSession(services, deps);
  return { session, services, mic, captures, openMicrophone };
}

async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
}

/** Calibrate, then speak for `speechMs` followed by silence. */
async function utterance(mic: { level: number }, speechMs = 1000) {
  mic.level = LOUD;
  await advance(speechMs);
  mic.level = QUIET;
  await advance(800);
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("ListeningSession", () => {
  it("is off by default and never opens the microphone until started", () => {
    const { session, openMicrophone } = setup();
    expect(session.getState().status).toBe("off");
    expect(openMicrophone).not.toHaveBeenCalled();
  });

  it("calibrates, records an utterance, transcribes it and feeds the conversation", async () => {
    const { session, services, mic, captures } = setup();
    await session.toggle();
    expect(session.getState()).toMatchObject({ status: "calibrating", route: "cloud-audio" });
    await advance(1100);
    expect(session.getState().status).toBe("listening");
    mic.level = LOUD;
    await advance(100);
    expect(session.getState().status).toBe("recording");
    mic.level = LOUD;
    await advance(900);
    mic.level = QUIET;
    await advance(800);
    expect(captures).toHaveLength(1);
    expect(captures[0]!.finished).toBe(true);
    expect(session.getState()).toMatchObject({
      status: "listening",
      latestQuestion: "Sam, would you like tea?",
      latestAddressed: true,
    });
    expect(services.conversation.getState().recent).toMatchObject([
      { text: "Sam, would you like tea?", addressed: true },
    ]);
    // The status line must not say this question stayed on the device.
    expect(session.heardByCloud("Sam, would you like tea?")).toBe(true);
    expect(session.heardByCloud("Typed question")).toBe(false);
  });

  it("accepts natural speech without a name during a started conversation and keeps at most three", async () => {
    const { session, services, mic } = setup({}, { text: "Is it raining?" });
    await session.start("auto");
    await advance(1100);
    for (let i = 0; i < 4; i++) await utterance(mic);
    const { recent, lastQuestion } = services.conversation.getState();
    expect(recent).toHaveLength(3);
    expect(lastQuestion).toMatchObject({ text: "Is it raining?", addressed: true });
  });

  it("discards short clips without transcribing", async () => {
    const { session, mic, captures } = setup();
    await session.start("auto");
    await advance(1100);
    await utterance(mic, 200);
    expect(captures).toHaveLength(1);
    expect(captures[0]!.cancelled).toBe(true);
    expect(captures[0]!.finished).toBe(false);
  });

  it("pauses capture while the device is speaking and discards the clip in progress", async () => {
    const { session, services, mic, captures } = setup();
    await session.start("auto");
    await advance(1100);
    mic.level = LOUD;
    await advance(300);
    const speaking = services.speech.speak("Yes please");
    expect(captures[0]!.cancelled).toBe(true);
    expect(session.getState().paused).toBe(true);
    await speaking;
    expect(session.getState().paused).toBe(false);
    // Hold speech on the fake so the pause stays observable.
    (services.speech as unknown as { setSpeaking(v: boolean): void }).setSpeaking(true);
    await advance(2000);
    expect(captures).toHaveLength(1);
    (services.speech as unknown as { setSpeaking(v: boolean): void }).setSpeaking(false);
    await advance(100);
    expect(captures).toHaveLength(2);
    expect(captures.every((c) => !c.finished)).toBe(true);
  });

  it("starts paused when the device is already speaking", async () => {
    const { session, services, mic, captures } = setup();
    (services.speech as unknown as { setSpeaking(v: boolean): void }).setSpeaking(true);
    await session.start("auto");
    mic.level = LOUD;
    await advance(3000);
    expect(captures).toHaveLength(0);
    expect(session.getState().paused).toBe(true);
  });

  it("Record Next Question records exactly one utterance", async () => {
    const { session, mic, captures } = setup();
    await session.recordNext();
    expect(session.getState()).toMatchObject({ mode: "manual", waitingForQuestion: true });
    await advance(1100);
    await utterance(mic);
    expect(captures).toHaveLength(1);
    expect(session.getState().waitingForQuestion).toBe(false);
    await utterance(mic);
    expect(captures).toHaveLength(1);
    await session.recordNext();
    await utterance(mic);
    expect(captures).toHaveLength(2);
    expect(session.active).toBe(true);
  });

  it("stops on Stop: closes the microphone, cancels audio and clears the conversation", async () => {
    const { session, services, mic, captures } = setup();
    await session.start("auto");
    await advance(1100);
    await utterance(mic);
    mic.level = LOUD;
    await advance(200);
    await session.toggle();
    expect(session.getState()).toMatchObject({ status: "off", latestQuestion: null });
    expect(mic.closed).toBe(1);
    expect(captures[1]!.cancelled).toBe(true);
    expect(services.conversation.getState().recent).toEqual([]);
    await advance(5000);
    expect(captures).toHaveLength(2);
  });

  it("releases the microphone while writing and expires the question at the original deadline", async () => {
    const {session, services, mic, captures} = setup({listeningSessionMinutes:1});
    await session.start("auto");
    await advance(1100);
    await utterance(mic);
    session.pauseForWriting();
    expect(mic.closed).toBe(1);
    expect(session.getState().status).toBe("writing");
    expect(services.conversation.getState().recent).toHaveLength(1);
    await advance(60000);
    expect(captures).toHaveLength(1);
    expect(mic.closed).toBe(1);
    expect(services.conversation.getState().recent).toEqual([]);
  });

  it("stops at the session limit from preferences", async () => {
    const { session, mic } = setup({ listeningSessionMinutes: 1 });
    await session.start("auto");
    await advance(59_000);
    expect(session.active).toBe(true);
    await advance(1000);
    expect(session.getState()).toMatchObject({
      status: "off",
      message: "Listening stopped: session time limit reached.",
    });
    expect(mic.closed).toBe(1);
  });

  it("ignores a transcription that finishes after Stop", async () => {
    let resolve!: (r: TranscriptResult) => void;
    const { session, services, mic } = setup({}, {
      result: () => new Promise((r) => (resolve = r)),
    });
    await session.start("auto");
    await advance(1100);
    await utterance(mic);
    expect(session.getState().status).toBe("transcribing");
    session.stop();
    resolve({ text: "late", route: "cloud-audio", latencyMs: 1 });
    await advance(10);
    expect(services.conversation.getState().recent).toEqual([]);
    expect(session.getState().status).toBe("off");
  });

  it("reports transcription errors and keeps listening", async () => {
    const { session, mic } = setup({}, { fail: true });
    await session.start("auto");
    await advance(1100);
    await utterance(mic);
    expect(session.getState()).toMatchObject({
      status: "listening",
      message: "Could not transcribe: boom.",
    });
  });

  it("emits metrics for the local route without transcript text", async () => {
    const { session, services, mic } = setup({ privacyMode: "private" }, { local: true });
    const emit = vi.spyOn(services.events, "emit");
    await session.start("auto");
    expect(session.getState().route).toBe("local-speech");
    await advance(1100);
    await utterance(mic);
    expect(emit).toHaveBeenCalledWith({
      type: "audio-transcription",
      route: "local-speech",
      latencyMs: 10,
      ok: true,
    });
    expect(services.ai.calls.transcribe).toBe(0);
  });

  it("shows Transcription unavailable without opening the microphone", async () => {
    const { session, openMicrophone } = setup({ privacyMode: "private" });
    await session.toggle();
    expect(session.getState().status).toBe("error");
    expect(session.getState().message).toMatch(/^Transcription unavailable: Private mode/);
    expect(openMicrophone).not.toHaveBeenCalled();
  });

  it("reports a denied microphone permission", async () => {
    const { session, openMicrophone } = setup();
    openMicrophone.mockRejectedValueOnce(Object.assign(new Error("no"), { name: "NotAllowedError" }));
    await session.start("auto");
    expect(session.getState()).toMatchObject({
      status: "error",
      message: expect.stringContaining("Allow it in Chrome"),
    });
  });
});

describe("chooseRoute", () => {
  const prefs = (patch: Partial<LocalPreferences>) =>
    new InMemoryPreferencesRepo(patch).get();
  const deps = (local: boolean, recorder = true) => ({
    localSpeechAvailable: async () => local,
    recorderSupported: () => recorder,
  });

  it("prefers verified local speech, even in private mode", async () => {
    expect(await chooseRoute(await prefs({}), deps(true))).toEqual({ route: "local-speech" });
  });

  it("uses cloud audio only with consent outside private mode", async () => {
    const cloud = { privacyMode: "smartHybrid" as const, consent: { cloudText: false, cloudAudio: true } };
    expect(await chooseRoute(await prefs(cloud), deps(false))).toEqual({ route: "cloud-audio" });
    expect(
      await chooseRoute(await prefs({ ...cloud, consent: { cloudText: true, cloudAudio: false } }), deps(false)),
    ).toMatchObject({ reason: expect.stringMatching(/consent is off/) });
    expect(await chooseRoute(await prefs(cloud), deps(false, false))).toMatchObject({
      reason: expect.stringMatching(/cannot record/),
    });
  });
});

describe("sessionLimitMs", () => {
  it("clamps to 1–30 minutes", () => {
    expect(sessionLimitMs(2)).toBe(120_000);
    expect(sessionLimitMs(0)).toBe(60_000);
    expect(sessionLimitMs(99)).toBe(1_800_000);
    expect(sessionLimitMs(Number.NaN)).toBe(120_000);
  });
});

it("starts a manual capture before speech detection and bounds silence without sending audio", async () => {
  const { session, captures, mic } = setup();
  await session.recordNext();
  await advance(1100);
  expect(session.getState().status).toBe("listening");
  expect(captures).toHaveLength(1);
  expect(captures[0]!.finished).toBe(false);
  await advance(12000);
  expect(captures[0]!.cancelled).toBe(true);
  expect(captures[0]!.finished).toBe(false);
  expect(mic.closed).toBe(1);
  expect(session.getState().message).toContain("No speech was detected");
  await session.recordNext();
  await advance(1100);
  await utterance(mic);
  expect(captures).toHaveLength(2);
  expect(session.getState().latestQuestion).toContain("Sam");
});

it("times out a stuck transcription, permits retry and ignores its late response", async () => {
  let resolve!: (result: TranscriptResult) => void;
  const { session, captures, mic, services } = setup({}, {
    result: () => new Promise((done) => { resolve = done; }),
  });
  await session.recordNext();
  await advance(1100);
  await utterance(mic);
  expect(session.getState().status).toBe("transcribing");
  await session.recordNext();
  expect(captures).toHaveLength(1);
  await advance(30000);
  expect(captures[0]!.cancelled).toBe(true);
  expect(session.getState().message).toContain("took too long");
  resolve({ text: "Late answer", route: "cloud-audio", latencyMs: 40000 });
  await advance(1);
  expect(services.conversation.getState().lastQuestion).toBeNull();
  await session.recordNext();
  expect(session.getState().waitingForQuestion).toBe(true);
  expect(captures).toHaveLength(2);
});

it("cancels an armed manual recording while the app speaks", async () => {
  const { session, services, captures } = setup();
  await session.recordNext();
  await advance(1100);
  const speaking = services.speech.speak("Hello");
  expect(captures[0]!.cancelled).toBe(true);
  await speaking;
  expect(captures).toHaveLength(2);
  expect(captures.every((capture) => !capture.finished)).toBe(true);
});

it("uses explicitly consented Cloud Enhanced audio even when local recognition exists", async () => {
  const deps = { localSpeechAvailable: async () => true, recorderSupported: () => true };
  const preferences = new InMemoryPreferencesRepo({
    privacyMode: "cloudEnhanced", consent: {cloudAudio: true, cloudText: false},
  });
  expect(await chooseRoute(await preferences.get(), deps)).toEqual({ route: "cloud-audio" });
  await preferences.update({ privacyMode: "private" });
  expect(await chooseRoute(await preferences.get(), deps)).toEqual({ route: "local-speech" });
});

it("handles preference failure before requesting microphone access", async () => {
  const { services, session, openMicrophone } = setup();
  vi.spyOn(services.preferences, "get").mockRejectedValueOnce(new Error("Could not load settings"));
  await session.recordNext();
  expect(session.getState()).toMatchObject({status: "error", message: "Could not load settings"});
  expect(openMicrophone).not.toHaveBeenCalled();
});

it("explains an App Check rejection without exposing the service response", async () => {
  const { AIError } = await import("../contracts");
  const {session, mic} = setup({}, {
    result: async () => { throw new AIError("network", "Request failed", {cause: new Error("403 App Check token rejected secret-response")}); },
  });
  await session.recordNext();
  await advance(1100);
  await utterance(mic);
  expect(session.getState().message).toContain("App Check registration");
  expect(session.getState().message).not.toContain("secret-response");
});

it("primes each local conversation capture before speech and reprimes after a reply finishes", async () => {
  const {session, captures, mic, services} = setup({}, {local:true, text:"Would you like tea?"});
  await session.start("auto");
  await advance(1100);
  expect(captures).toHaveLength(1);
  expect(captures[0]!.finished).toBe(false);
  await utterance(mic);
  expect(captures[0]!.finished).toBe(true);
  expect(captures).toHaveLength(2);
  const speaking = services.speech.speak("Yes please");
  expect(captures[1]!.cancelled).toBe(true);
  await speaking;
  expect(captures).toHaveLength(3);
  await utterance(mic);
  expect(captures[2]!.finished).toBe(true);
  session.stop();
});

it("preserves the question and original deadline while a helper command pauses capture", async () => {
  const { session, services } = setup({ listeningSessionMinutes: 1 });
  await session.start("auto");
  await advance(3000);
  services.conversation.addUtterance("Would you like tea?", true);
  const question = services.conversation.getState().lastQuestion;
  const resume = session.pauseForCommand();
  expect(session.getState().paused).toBe(true);
  await services.speech.speak("A selected phrase");
  expect(session.getState().paused).toBe(true);
  await advance(10000);
  resume();
  expect(services.conversation.getState().lastQuestion).toBe(question);
  expect(session.getState().paused).toBe(false);
  await advance(47000);
  expect(session.active).toBe(false);
});
