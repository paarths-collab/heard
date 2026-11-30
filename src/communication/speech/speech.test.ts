import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDefaultServices } from "../../app/services/ServicesProvider";
import { InMemoryPreferencesRepo, SimpleEventBus } from "../../contracts/fakes";
import { type PlaybackOptions } from "./index";
import { speechChunks } from "./chunks";

class MockUtterance {
  voice?: SpeechSynthesisVoice;
  rate = 0;
  pitch = 0;
  volume = 0;
  onstart?: () => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;

  constructor(readonly text: string) {}
}

const local = {
  voiceURI: "local",
  name: "Local",
  lang: "en-GB",
  localService: true,
  default: false,
};
const remote = {
  ...local,
  voiceURI: "remote",
  lang: "en",
  localService: false,
  default: true,
};
const french = { ...local, voiceURI: "fr", lang: "fr-FR" };
const synth = Object.assign(new EventTarget(), {
  getVoices: vi.fn(() => [remote, french, local]),
  speak: vi.fn<(utterance: MockUtterance) => void>(),
  cancel: vi.fn(),
});

function setup() {
  const events = new SimpleEventBus();
  const metrics = vi.fn();
  events.subscribe(metrics);
  const preferences = new InMemoryPreferencesRepo();
  const { speech } = createDefaultServices({ preferences, events });
  return { speech, preferences, metrics };
}

async function utterance(index = 0) {
  await vi.waitFor(
    () => expect(synth.speak.mock.calls.length).toBeGreaterThan(index),
    { interval: 1 },
  );
  return synth.speak.mock.calls[index]![0];
}

beforeEach(() => {
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  synth.getVoices.mockImplementation(() => [remote, french, local]);
});

it("waits for Chrome's English voices and lists local candidates first", async () => {
  const { speech } = setup();
  synth.getVoices.mockReturnValue([]);
  const result = speech.voices();
  synth.dispatchEvent(new Event("voiceschanged"));
  synth.getVoices.mockReturnValue([remote, french, local]);
  synth.dispatchEvent(new Event("voiceschanged"));
  expect(await result).toEqual(
    [local, remote].map((v) => ({
      id: v.voiceURI,
      name: v.name,
      lang: v.lang,
      localService: v.localService,
      offlineVerified: false,
    })),
  );
  expect(synth.speak).not.toHaveBeenCalled();
});

it("returns an empty list if Chrome never loads voices and retries on the next call", async () => {
  vi.useFakeTimers();
  synth.getVoices.mockReturnValue([]);
  const { speech } = setup();
  const pending = speech.voices();
  await vi.runAllTimersAsync();
  expect(await pending).toEqual([]);
  synth.getVoices.mockReturnValue([local]);
  expect(await speech.voices()).toHaveLength(1);
});

it("keeps the microphone paused across sentences and resolves after the final end", async () => {
  const { speech, metrics } = setup();
  const changes = vi.fn();
  const unsubscribe = speech.onSpeakingChange(changes);
  const options: PlaybackOptions = { origin: "saved-phrase" };
  const finished = vi.fn();
  const playing = speech
    .speak("Yes, please. Thank you!", options)
    .then(finished);
  const first = await utterance();
  expect(first).toMatchObject({
    text: "Yes, please.",
    voice: local,
    rate: 1,
    pitch: 1,
    volume: 1,
  });
  first.onstart?.();
  expect(speech.isSpeaking()).toBe(true);
  first.onend?.();
  const second = await utterance(1);
  expect(second.text).toBe("Thank you!");
  second.onstart?.();
  expect(finished).not.toHaveBeenCalled();
  expect(metrics).not.toHaveBeenCalled();
  expect(changes.mock.calls).toEqual([[true]]);
  second.onend?.();
  await playing;
  expect(finished).toHaveBeenCalledOnce();
  expect(speech.isSpeaking()).toBe(false);
  expect(changes.mock.calls).toEqual([[true], [false]]);
  expect(metrics.mock.calls).toEqual([
    [{ type: "phrase-spoken", origin: "saved-phrase" }],
  ]);

  unsubscribe();
  const repeated = speech.repeatLast();
  for (const index of [2, 3]) {
    const next = await utterance(index);
    expect(next.text).toBe(index === 2 ? first.text : second.text);
    next.onstart?.();
    next.onend?.();
  }
  await repeated;
  expect(changes).toHaveBeenCalledTimes(2);
  expect(metrics).toHaveBeenCalledOnce();
});

it("cancels interrupted speech even if Chrome omits its cancel callback", async () => {
  const { speech, metrics } = setup();
  const options: PlaybackOptions = { origin: "history" };
  const old = expect(
    speech.speak("Old. More old text.", options),
  ).rejects.toMatchObject({ name: "AbortError" });
  const first = await utterance();
  first.onstart?.();
  const lateEnd = first.onend;
  const current = expect(speech.speak("New text.")).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(synth.cancel).toHaveBeenCalledOnce();
  await old;
  const second = await utterance(1);
  second.onstart?.();
  lateEnd?.();
  expect(speech.isSpeaking()).toBe(true);
  speech.stop();
  await current;
  expect(synth.cancel).toHaveBeenCalledTimes(2);
  expect(speech.isSpeaking()).toBe(false);
  expect(synth.speak).toHaveBeenCalledTimes(2);
  expect(metrics).not.toHaveBeenCalled();
});

it("never plays a request replaced while waiting for voices", async () => {
  const { speech } = setup();
  synth.getVoices.mockReturnValue([]);
  const old = expect(speech.speak("Old.")).rejects.toMatchObject({
    name: "AbortError",
  });
  const newer = speech.speak("New.");
  await old;
  synth.getVoices.mockReturnValue([local]);
  synth.dispatchEvent(new Event("voiceschanged"));
  const current = await utterance();
  expect(current.text).toBe("New.");
  current.onend?.();
  await newer;
  expect(synth.speak).toHaveBeenCalledOnce();
});

it("rejects synthesis errors without recording a completed phrase", async () => {
  const { speech, metrics } = setup();
  const options: PlaybackOptions = { origin: "saved-phrase" };
  const failed = expect(
    speech.speak("First. Second.", options),
  ).rejects.toThrow("audio-busy");
  const current = await utterance();
  current.onstart?.();
  current.onerror?.({ error: "audio-busy" });
  await failed;
  await speech.repeatLast();
  expect(speech.isSpeaking()).toBe(false);
  expect(synth.speak).toHaveBeenCalledOnce();
  expect(metrics).not.toHaveBeenCalled();
});

it("uses the saved voice, protects private text, and applies bounded settings", async () => {
  const { speech, preferences } = setup();
  await preferences.update({ voiceId: remote.voiceURI, privacyMode: "cloudEnhanced" });
  const options: PlaybackOptions = { rate: 2, pitch: 3, volume: 0 };
  const pending = speech.speak("Hello.", options);
  const current = await utterance();
  expect(current).toMatchObject({
    voice: remote,
    rate: 2,
    pitch: 2,
    volume: 0,
  });
  current.onend?.();
  await pending;
  await preferences.update({ privacyMode: "private" });
  const privatePlayback = speech.speak("Private.");
  const privateVoice = await utterance(1);
  expect(privateVoice.voice).toBe(local);
  privateVoice.onend?.();
  await privatePlayback;
  await expect(speech.speak("Private.", { voiceId: remote.voiceURI })).rejects.toThrow(
    "local speech voice",
  );
  await expect(speech.speak("Test.", { voiceId: "missing" })).rejects.toThrow(
    "unavailable",
  );
});

it("tests the exact local voice without replacing the last message or logging a metric", async () => {
  const { speech, metrics } = setup();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const spoken = speech.speak("Hello.");
  (await utterance()).onend?.();
  await spoken;
  expect(await speech.verifyOfflineVoice("missing")).toBe(false);
  expect(await speech.verifyOfflineVoice(remote.voiceURI)).toBe(false);
  const probe = speech.verifyOfflineVoice(local.voiceURI);
  const sample = await utterance(1);
  expect(sample.voice).toBe(local);
  sample.onstart?.();
  sample.onend?.();
  expect(await probe).toBe(true);
  expect((await speech.voices())[0]?.offlineVerified).toBe(true);

  const repeated = speech.repeatLast();
  const last = await utterance(2);
  expect(last.text).toBe("Hello.");
  last.onend?.();
  await repeated;
  expect(metrics).not.toHaveBeenCalled();
});

it("reports successful online playback without marking the voice offline-ready", async () => {
  const { speech } = setup();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const probe = speech.verifyOfflineVoice(local.voiceURI);
  const sample = await utterance();
  sample.onstart?.();
  sample.onend?.();
  expect(await probe).toBe(true);
  expect((await speech.voices())[0]?.offlineVerified).toBe(false);
});

it("handles browsers without speech synthesis", async () => {
  vi.stubGlobal("speechSynthesis", undefined);
  const { speech } = setup();
  expect(await speech.voices()).toEqual([]);
  await expect(speech.speak("Hello.")).rejects.toThrow("unavailable");
  expect(await speech.verifyOfflineVoice(local.voiceURI)).toBe(false);
  await speech.repeatLast();
  expect(speech.isSpeaking()).toBe(false);
});

it.each(["end alone", "error", "silence", "interruption"])(
  "fails verification on %s",
  async (failure) => {
    vi.useFakeTimers();
    const { speech } = setup();
    const probe = speech.verifyOfflineVoice(local.voiceURI);
    const sample = await utterance();
    if (failure === "end alone") sample.onend?.();
    if (failure === "error") sample.onerror?.({ error: "synthesis-failed" });
    if (failure === "silence") await vi.runAllTimersAsync();
    if (failure === "interruption") speech.stop();
    expect(await probe).toBe(false);
    expect((await speech.voices())[0]?.offlineVerified).toBe(false);
  },
);

it("keeps long sentences bounded and preserves words, punctuation and surrogate pairs", () => {
  expect(speechChunks("   ")).toEqual([]);
  const sentence = "please ".repeat(50) + "help!";
  const chunks = speechChunks(sentence);
  expect(chunks.join(" ")).toBe(sentence);
  expect(chunks.every((chunk) => chunk.length <= 180)).toBe(true);
  const word = "x" + "🙂".repeat(120);
  const split = speechChunks(word);
  expect(split.join("")).toBe(word);
  expect(split.every((chunk) => !/[\uD800-\uDBFF]$/u.test(chunk))).toBe(true);
});

it("releases speaking state when a voice never ends, then permits another selection", async () => {
  vi.useFakeTimers();
  const { speech, metrics } = setup();
  const pending = expect(speech.speak("Thank you.")).rejects.toThrow("timed out");
  const first = await utterance();
  first.onstart?.();
  expect(speech.isSpeaking()).toBe(true);
  await vi.advanceTimersByTimeAsync(30000);
  await pending;
  expect(speech.isSpeaking()).toBe(false);
  expect(metrics).not.toHaveBeenCalled();
  const retry = speech.speak("Yes.");
  const second = await utterance(1);
  second.onstart?.();
  second.onend?.();
  await retry;
  expect(speech.isSpeaking()).toBe(false);
});

it("uses an installed local voice when the selected online voice cannot work offline", async () => {
  vi.stubGlobal("navigator", {...navigator, onLine:false});
  const {speech,preferences} = setup();
  await preferences.update({voiceId:"remote", privacyMode:"smartHybrid"});
  const playing = speech.speak("Thank you.");
  const next = await utterance();
  expect(next.voice).toEqual(local);
  next.onstart?.();
  next.onend?.();
  await playing;
});
