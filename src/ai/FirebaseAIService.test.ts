import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FirebaseApp } from "firebase/app";
import { AIError, type Consent, type PrivacyMode } from "../contracts/ai";
import type { AppEvent } from "../contracts/events";
import { SimpleEventBus } from "../contracts/fakes";
import { DEFAULT_PREFERENCES, type LocalPreferences, type PreferencesRepo } from "../contracts/storage";
import { createEvaluationAI } from "../evaluation/runner";
import { FirebaseAIService } from "./FirebaseAIService";
import { assertAllowed } from "./policy";
import { MeaningIndex, setMeaningIndex } from "../communication/predict/semantic";

interface MockModel {
  params: { mode: string; inCloudParams?: { model?: string }; onDeviceParams?: unknown };
  generateContent: ReturnType<typeof vi.fn>;
  initializeDeviceModel: ReturnType<typeof vi.fn>;
}

const sdk = vi.hoisted(() => ({
  models: [] as MockModel[],
  respond: (() => Promise.resolve({})) as (params: MockModel["params"], request: unknown) => Promise<unknown>,
}));

vi.mock("firebase/ai", () => ({
  getAI: vi.fn(() => ({ ai: true })),
  GoogleAIBackend: class {},
  ThinkingLevel: { MEDIUM: "MEDIUM" },
  InferenceMode: {
    PREFER_ON_DEVICE: "prefer_on_device",
    ONLY_ON_DEVICE: "only_on_device",
    ONLY_IN_CLOUD: "only_in_cloud",
    PREFER_IN_CLOUD: "prefer_in_cloud",
  },
  Schema: {
    object: (x: unknown) => x,
    array: (x: unknown) => x,
    string: () => ({ type: "string" }),
  },
  getGenerativeModel: vi.fn((_ai: unknown, params: MockModel["params"]) => {
    const model: MockModel = {
      params,
      generateContent: vi.fn((request: unknown) => sdk.respond(params, request)),
      initializeDeviceModel: vi.fn(async (onProgress?: (n: number) => void) => onProgress?.(0.5)),
    };
    sdk.models.push(model);
    return model;
  }),
}));

vi.mock("../firebase/client", () => ({ appCheckReady: Promise.resolve({ app: {} }) }));

const VALID = '{"suggestions": ["Yes, please.", "No, thank you.", "Maybe later."]}';

function reply(text: string, source?: "on_device" | "in_cloud") {
  return Promise.resolve({ response: { text: () => text, inferenceSource: source } });
}

function sourceFor(mode: string) {
  return mode === "only_on_device" || mode === "prefer_on_device" ? "on_device" : "in_cloud";
}

function setup(mode: PrivacyMode, consent: Partial<Consent> = {}, options = {}) {
  let prefs: LocalPreferences = {
    ...DEFAULT_PREFERENCES,
    privacyMode: mode,
    consent: { cloudText: false, cloudAudio: false, ...consent },
  };
  const preferences: PreferencesRepo = {
    get: async () => prefs,
    update: async (patch) => (prefs = { ...prefs, ...patch }),
    subscribe: () => () => {},
  };
  const events = new SimpleEventBus();
  const emitted: AppEvent[] = [];
  events.subscribe((e) => emitted.push(e));
  const ai = new FirebaseAIService(() => ({ preferences, events }), {
    ready: async () => ({}) as FirebaseApp,
    ...options,
  });
  return { ai, emitted, preferences };
}

const ctx = {
  question: "Would you like some tea?",
  recentUtterances: ["one", "two", "three", "four"],
  phrases: ["I like tea with milk.", "Turn on the radio."],
  selectedHistory: ["Tea sounds lovely."],
  language: "en" as const,
};

const abbrCtx = { recentUtterances: [], phrases: [], language: "en" as const };

function allRequests(models: MockModel[]) {
  return models.flatMap((m) => m.generateContent.mock.calls.map((c) => c[0] as unknown));
}

beforeEach(() => {
  sdk.models.length = 0;
  sdk.respond = (params) => reply(VALID, sourceFor(params.mode));
  vi.stubGlobal("LanguageModel", {
    availability: vi.fn(async () => "available"),
    create: vi.fn(),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("patient-confirmed personalization", () => {
  it("keeps medium reasoning when the faster Flash-Lite model is configured", async () => {
    const { ai } = setup("cloudEnhanced", { cloudText: true }, { cloudModel: "gemini-3.5-flash-lite" });
    await ai.generateReplies(ctx);
    expect(sdk.models[0]!.params.inCloudParams).toMatchObject({
      model: "gemini-3.5-flash-lite",
      generationConfig: { thinkingConfig: { thinkingLevel: "MEDIUM" } },
    });
  });
  const profile = {
    style: "brief" as const,
    shareWithCloud: false,
    notes: [
      { id: "drink", kind: "preference" as const, cues: "tea water drink", text: "I prefer tea without sugar." },
      { id: "music", kind: "routine" as const, cues: "music evening", text: "I listen to quiet music in the evening." },
    ],
  };
  it.each([
    ["private", false, true],
    ["smartHybrid", false, false],
    ["cloudEnhanced", false, false],
    ["smartHybrid", true, true],
    ["cloudEnhanced", true, true],
  ] as const)("gates notes and style in %s with separate sharing %s", async (mode, shareWithCloud, included) => {
    const { ai, preferences, emitted } = setup(mode, { cloudText: true });
    await preferences.update({ communicationProfile: { ...profile, shareWithCloud } });
    await ai.generateReplies(ctx);
    const prompt = allRequests(sdk.models)[0] as string;
    expect(prompt.includes("I prefer tea without sugar.")).toBe(included);
    expect(prompt.includes("Reply style: brief")).toBe(included);
    expect(prompt.includes("Tea sounds lovely.")).toBe(included);
    expect(prompt.includes("using its specific detail first")).toBe(included);
    expect(prompt).not.toContain("quiet music");
    expect(JSON.stringify(emitted)).not.toContain("sugar");
  });
  it("adds a note related in meaning when no keyword matches, and only on this device", async () => {
    // Fake on-device model: thirst and drinks share one direction.
    const axis = (text: string) => Float32Array.from(/thirsty|tea|drink/i.test(text) ? [1, 0] : [0, 1]);
    setMeaningIndex(new MeaningIndex({ embed: async (texts) => texts.map(axis) }));
    try {
      const { ai, preferences, emitted } = setup("private");
      await preferences.update({ communicationProfile: profile });
      await ai.generateReplies({ ...ctx, question: "Are you thirsty?" });
      const prompt = allRequests(sdk.models)[0] as string;
      expect(prompt).toContain("I prefer tea without sugar.");
      expect(prompt).not.toContain("quiet music");
      expect(JSON.stringify(emitted)).not.toContain("sugar");
    } finally {
      setMeaningIndex(new MeaningIndex(null));
    }
  });
  it.each([
    ["private", false, true],
    ["smartHybrid", false, false],
    ["smartHybrid", true, true],
    ["cloudEnhanced", true, true],
  ] as const)("sends the compressed context memory in %s with sharing %s: %s", async (mode, shareWithCloud, included) => {
    const { ai, preferences } = setup(mode, { cloudText: true });
    await preferences.update({ communicationProfile: { ...profile, shareWithCloud } });
    const memory = {
      builtAt: 1,
      favourites: [{ text: "Tea, no sugar.", count: 4 }],
      preferences: ["I prefer tea without sugar."],
      routines: ["I listen to quiet music in the evening."],
      topics: ["tea", "music"],
      source: { chosenReplies: 3, notes: 2 },
    };
    await ai.generateReplies({ ...ctx, memory });
    const prompt = allRequests(sdk.models)[0] as string;
    expect(prompt.includes('"Tea, no sugar." (4 times)')).toBe(included);
    expect(prompt.includes("Topics that come up: tea, music")).toBe(included);
  });
  it("rechecks profile-sharing revocation immediately before dispatch", async () => {
    let release!: (app: FirebaseApp) => void;
    const ready = vi.fn(() => new Promise<FirebaseApp>((resolve) => { release = resolve; }));
    const { ai, preferences } = setup("cloudEnhanced", { cloudText: true }, { ready });
    await preferences.update({ communicationProfile: { ...profile, shareWithCloud: true } });
    const pending = ai.generateReplies(ctx);
    await vi.waitFor(() => expect(ready).toHaveBeenCalled());
    await preferences.update({ communicationProfile: profile });
    release({} as FirebaseApp);
    await pending;
    expect(allRequests(sdk.models)[0]).not.toContain("I prefer tea without sugar.");
    expect(allRequests(sdk.models)[0]).not.toContain("Reply style: brief");
  });
  it("supplies relevant notes to word prediction without conflicting sentence-length instructions", async () => {
    const { ai, preferences } = setup("private");
    await preferences.update({ communicationProfile: profile });
    sdk.respond = (params) => reply('{"suggestions":["tea","water"]}', sourceFor(params.mode));
    await ai.predictNextWords("Tea or water?", "");
    const prompt = allRequests(sdk.models)[0] as string;
    expect(prompt).toContain("I prefer tea without sugar.");
    expect(prompt).not.toContain("2 to 5 words");
    expect(prompt).not.toContain("quiet music");
  });
  it("filters explicitly unavailable choices even when the model ignores the prompt", async () => {
    const { ai } = setup("private");
    sdk.respond = (params) => reply('{"suggestions":["Tea, please.","Water, please.","Juice, please."]}', sourceFor(params.mode));
    const result = await ai.generateReplies({ ...ctx, question: "We are out of tea. Would you like water or juice?" });
    expect(result.suggestions).toEqual(["Water, please.", "Juice, please."]);
  });
});

describe("assertAllowed", () => {
  const none = { cloudText: false, cloudAudio: false };
  const all = { cloudText: true, cloudAudio: true };

  it("maps privacy mode and consent to an inference mode", () => {
    expect(assertAllowed("replies", "private", all)).toBe("only_on_device");
    expect(assertAllowed("replies", "smartHybrid", none)).toBe("only_on_device");
    expect(assertAllowed("replies", "smartHybrid", all)).toBe("prefer_on_device");
    expect(assertAllowed("replies", "cloudEnhanced", all)).toBe("only_in_cloud");
    expect(() => assertAllowed("replies", "cloudEnhanced", none)).toThrow(AIError);
  });

  it("switches Smart Hybrid abbreviations to cloud first only by config", () => {
    expect(assertAllowed("abbreviation", "smartHybrid", all)).toBe("prefer_on_device");
    expect(assertAllowed("abbreviation", "smartHybrid", all, "cloud-first")).toBe("prefer_in_cloud");
    expect(assertAllowed("abbreviation", "private", all, "cloud-first")).toBe("only_on_device");
  });

  it("gates audio on cloud audio consent and never in Private mode", () => {
    expect(() => assertAllowed("transcription", "private", all)).toThrow(AIError);
    expect(() => assertAllowed("transcription", "smartHybrid", { ...none, cloudText: true })).toThrow(AIError);
    expect(assertAllowed("transcription", "smartHybrid", { ...none, cloudAudio: true })).toBe("only_in_cloud");
    expect(() => assertAllowed("fast-path", "cloudEnhanced", { ...none, cloudAudio: true })).toThrow(AIError);
    expect(assertAllowed("fast-path", "cloudEnhanced", all)).toBe("only_in_cloud");
  });
});

describe("FirebaseAIService text generation", () => {
  it("Private mode never creates a cloud-capable model, even with consent (spec test 11)", async () => {
    const { ai } = setup("private", { cloudText: true, cloudAudio: true });
    await ai.generateReplies(ctx);
    await ai.expandAbbreviation("ywt", abbrCtx).catch(() => {});
    await expect(ai.transcribe(new Blob(["x"]))).rejects.toMatchObject({ kind: "consent-required" });
    expect(sdk.models).toHaveLength(1);
    expect(sdk.models[0]!.params.mode).toBe("only_on_device");
    expect(sdk.models[0]!.params.inCloudParams).toBeUndefined();
  });

  it("Smart Hybrid without consent behaves as Private", async () => {
    const { ai } = setup("smartHybrid");
    const result = await ai.generateReplies(ctx);
    expect(sdk.models.map((m) => m.params.mode)).toEqual(["only_on_device"]);
    expect(sdk.models[0]!.params.inCloudParams).toBeUndefined();
    expect(result.inferenceSource).toBe("ON_DEVICE");
  });

  it("Smart Hybrid with consent prefers the device and reports the actual source", async () => {
    sdk.respond = () => reply(VALID, "in_cloud"); // device unavailable: SDK fell back
    const { ai, emitted } = setup("smartHybrid", { cloudText: true });
    const result = await ai.generateReplies(ctx);
    const params = sdk.models[0]!.params;
    expect(params.mode).toBe("prefer_on_device");
    expect(params.inCloudParams?.model).toBe("gemini-4-hydrogen");
    expect(params.inCloudParams).toMatchObject({
      generationConfig: { thinkingConfig: { thinkingLevel: "MEDIUM" } },
    });
    expect(params.onDeviceParams).toMatchObject({
      createOptions: {
        expectedInputs: [{ type: "text", languages: ["en"] }],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      },
    });
    expect(result.inferenceSource).toBe("IN_CLOUD");
    expect(result.suggestions).toEqual(["Yes, please.", "No, thank you.", "Maybe later."]);
    expect(emitted).toEqual([
      { type: "ai-request", task: "replies", source: "IN_CLOUD", latencyMs: expect.any(Number), ok: true },
    ]);
  });

  it("Cloud Enhanced uses ONLY_IN_CLOUD and requires cloud text consent", async () => {
    const denied = setup("cloudEnhanced");
    await expect(denied.ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "consent-required" });
    expect(sdk.models).toHaveLength(0);
    expect(denied.emitted[0]).toMatchObject({ type: "ai-request", ok: false, source: null });

    const allowed = setup("cloudEnhanced", { cloudText: true }, { cloudModel: "custom-model" });
    const result = await allowed.ai.generateReplies(ctx);
    expect(sdk.models[0]!.params).toMatchObject({ mode: "only_in_cloud", inCloudParams: { model: "custom-model" } });
    expect(sdk.models[0]!.params.inCloudParams).not.toHaveProperty("generationConfig.thinkingConfig");
    expect(result.inferenceSource).toBe("IN_CLOUD");
  });

  it("does not label suggestions when the SDK omits the inference source", async () => {
    sdk.respond = () => reply(VALID);
    const { ai, emitted } = setup("smartHybrid", { cloudText: true });
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "invalid-output" });
    expect(emitted).toEqual([
      { type: "ai-request", task: "replies", source: null, latencyMs: expect.any(Number), ok: false },
    ]);
  });

  it("does not retry in the cloud after consent is withdrawn", async () => {
    const { ai, preferences } = setup("cloudEnhanced", { cloudText: true });
    sdk.respond = async () => {
      await preferences.update({ consent: { cloudText: false, cloudAudio: false } });
      return reply("invalid reply", "in_cloud");
    };
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "consent-required" });
    expect(sdk.models[0]!.generateContent).toHaveBeenCalledTimes(1);
  });

  it("drops text and audio prepared for a previous account before dispatch", async () => {
    let current = true;
    const session = { signal: new AbortController().signal, isCurrent: () => current };
    let release!: (app: FirebaseApp) => void;
    const ready = vi.fn(() => new Promise<FirebaseApp>((resolve) => { release = resolve; }));
    const { ai } = setup("cloudEnhanced", { cloudText: true, cloudAudio: true }, { ready, session });
    const pending = Promise.allSettled([
      ai.generateReplies(ctx),
      ai.transcribe(new Blob(["fixture"], { type: "audio/webm" })),
    ]);
    await vi.waitFor(() => expect(ready).toHaveBeenCalled());
    current = false;
    release({} as FirebaseApp);
    for (const result of await pending)
      expect(result).toMatchObject({ status: "rejected", reason: { kind: "aborted" } });
    expect(allRequests(sdk.models)).toEqual([]);
  });

  it("requires the account that consented even for a synthetic cloud evaluation", async () => {
    const { preferences } = setup("cloudEnhanced", { cloudText: true });
    const ai = createEvaluationAI("ONLY_IN_CLOUD",
      { preferences, events: new SimpleEventBus() },
      { signal: new AbortController().signal, isCurrent: () => false },
    );
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "aborted" });
    expect(allRequests(sdk.models)).toEqual([]);
  });

  it("aborts an outstanding cloud request when its session ends", async () => {
    const lifetime = new AbortController();
    const session = { signal: lifetime.signal, isCurrent: () => true };
    const { ai, emitted } = setup("cloudEnhanced", { cloudText: true }, { session });
    sdk.respond = () => new Promise(() => {});
    const request = ai.generateReplies(ctx, new AbortController().signal);
    await vi.waitFor(() => expect(allRequests(sdk.models)).toHaveLength(1));
    const sentSignal = sdk.models[0]!.generateContent.mock.calls[0]![1].signal;
    lifetime.abort();
    expect(sentSignal.aborted).toBe(true);
    await expect(request).rejects.toMatchObject({ kind: "aborted" });
    expect(emitted).toEqual([]);
  });

  it("builds the prompt within the spec §8 limits and never emits prompt text", async () => {
    const { ai, emitted } = setup("private");
    await ai.generateReplies(ctx);
    const prompt = sdk.models[0]!.generateContent.mock.calls[0]![0] as string;
    expect(prompt).toContain('Question to the user: "Would you like some tea?"');
    expect(prompt).not.toContain("- one");
    expect(prompt).toContain("- four");
    expect(prompt).toContain("I like tea with milk.");
    expect(prompt).toContain("Tea sounds lovely.");
    expect(prompt).not.toContain("radio"); // not relevant to the question
    expect(JSON.stringify(emitted)).not.toContain("tea");
  });

  it("keeps at most 5 approved phrases in the prompt when given the full list", async () => {
    const { ai } = setup("private");
    const many = Array.from({ length: 12 }, (_, i) => `Tea choice ${i}.`);
    await ai.generateReplies({ ...ctx, phrases: many });
    const prompt = sdk.models[0]!.generateContent.mock.calls[0]![0] as string;
    expect(many.filter((text) => prompt.includes(text)).length).toBeLessThanOrEqual(5);
  });

  it("ranks candidates matching personal history first", async () => {
    sdk.respond = () => reply('{"suggestions": ["No, thank you.", "Tea sounds lovely."]}', "on_device");
    const { ai } = setup("private");
    const result = await ai.generateReplies(ctx);
    expect(result.suggestions).toEqual(["Tea sounds lovely.", "No, thank you."]);
  });

  it("parses a fenced or numbered-list response", async () => {
    sdk.respond = () => reply("1. Yes, please.\n2) No thanks.\n- Later.", "on_device");
    const { ai } = setup("private");
    expect((await ai.generateReplies(ctx)).suggestions).toEqual(["Yes, please.", "No thanks.", "Later."]);
    sdk.respond = () => reply('```json\n{"suggestions": ["Sure."]}\n```', "on_device");
    expect((await ai.generateReplies(ctx)).suggestions).toEqual(["Sure."]);
  });

  it("retries invalid output once, then fails with invalid-output", async () => {
    const responses = ["not json at all", VALID];
    sdk.respond = () => reply(responses.shift() ?? "", "on_device");
    const first = setup("private");
    expect((await first.ai.generateReplies(ctx)).suggestions).toHaveLength(3);
    expect(sdk.models[0]!.generateContent).toHaveBeenCalledTimes(2);

    sdk.models.length = 0;
    sdk.respond = () => reply('{"suggestions": []}', "on_device");
    const second = setup("private");
    await expect(second.ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "invalid-output" });
    expect(sdk.models[0]!.generateContent).toHaveBeenCalledTimes(2);
    expect(second.emitted[0]).toMatchObject({ ok: false, source: "ON_DEVICE" });
  });

  it("drops expansions whose initials do not match", async () => {
    sdk.respond = () =>
      reply('{"suggestions": ["I want to go to bed.", "I want to go to the bed.", "I wish to go to bed."]}', "on_device");
    const { ai } = setup("private");
    const result = await ai.expandAbbreviation("IWGTB", abbrCtx);
    expect(result.suggestions).toEqual(["I want to go to bed.", "I wish to go to bed."]);
  });

  it("aborts a pending request without emitting an event", async () => {
    sdk.respond = () => new Promise(() => {});
    const { ai, emitted } = setup("private");
    const controller = new AbortController();
    const pending = ai.generateReplies(ctx, controller.signal);
    await vi.waitFor(() => expect(sdk.models[0]?.generateContent).toHaveBeenCalled());
    expect(sdk.models[0]!.generateContent.mock.calls[0]![1]).toEqual({ signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ kind: "aborted" });
    expect(emitted).toEqual([]);

    await expect(ai.generateReplies(ctx, controller.signal)).rejects.toMatchObject({ kind: "aborted" });
    expect(sdk.models[0]!.generateContent).toHaveBeenCalledTimes(1);
  });

  it("maps SDK and network errors to AIErrorKind", async () => {
    const { ai } = setup("private");
    sdk.respond = () => Promise.reject(Object.assign(new Error("x"), { code: "api-not-enabled" }));
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "model-unavailable" });
    sdk.respond = () => Promise.reject(Object.assign(new Error("x"), { code: "fetch-error" }));
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "network" });
    sdk.respond = () => Promise.reject(new TypeError("Failed to fetch"));
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "network" });
    sdk.respond = () => Promise.reject(Object.assign(new Error("x"), { code: "response-error" }));
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "unknown" });
  });

  it("reports model-unavailable when Firebase is not configured", async () => {
    const { ai } = setup("private", {}, { ready: () => Promise.reject(new Error("no config")) });
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "model-unavailable" });
  });
});

describe("FirebaseAIService local model", () => {
  it("reports unavailable without the Prompt API", async () => {
    vi.stubGlobal("LanguageModel", undefined);
    const { ai } = setup("private");
    await ai.refreshStatus();
    expect(ai.status).toBe("unavailable");
  });

  it.each([
    ["private", true, undefined],
    ["smartHybrid", false, { availability: async () => "available" }],
  ] as const)("fails closed for %s when the local provider is missing or incomplete", async (mode, cloudText, provider) => {
    vi.stubGlobal("LanguageModel", provider);
    const { ai } = setup(mode, { cloudText });
    await expect(ai.generateReplies(ctx)).rejects.toMatchObject({ kind: "model-unavailable" });
    await expect(ai.expandAbbreviation("TY", abbrCtx)).rejects.toMatchObject({ kind: "model-unavailable" });
    await expect(ai.predictNextWords(ctx.question, "")).rejects.toMatchObject({ kind: "model-unavailable" });
    expect(sdk.models).toHaveLength(0);
  });

  it("still permits consented cloud generation when the local provider is missing", async () => {
    vi.stubGlobal("LanguageModel", undefined);
    const { ai } = setup("smartHybrid", { cloudText: true });
    sdk.respond = () => reply(VALID, "in_cloud");
    await expect(ai.generateReplies(ctx)).resolves.toMatchObject({ inferenceSource: "IN_CLOUD" });
  });

  it("initialises the on-device-only model with progress", async () => {
    const availability = vi.fn(async () => "available");
    vi.stubGlobal("LanguageModel", { availability, create: vi.fn() });
    try {
      const { ai } = setup("private");
      const seen: string[] = [];
      ai.onStatusChange((s) => seen.push(s));
      const progress: number[] = [];
      expect(await ai.initializeLocalModel((p) => progress.push(p))).toBe("available");
      expect(progress).toEqual([0.5, 1]);
      expect(sdk.models[0]!.params.mode).toBe("only_on_device");
      expect(sdk.models[0]!.initializeDeviceModel).toHaveBeenCalledTimes(1);
      expect(seen).toContain("downloading");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("FirebaseAIService transcription", () => {
  const clip = () => new Blob(["audio-bytes"], { type: "audio/webm" });

  it("does not create the audio model without cloud audio consent", async () => {
    const { ai, emitted } = setup("cloudEnhanced", { cloudText: true });
    await expect(ai.transcribe(clip())).rejects.toMatchObject({ kind: "consent-required" });
    expect(sdk.models).toHaveLength(0);
    expect(emitted).toEqual([
      { type: "audio-transcription", route: "cloud-audio", latencyMs: expect.any(Number), ok: false },
    ]);
  });

  it("checks consent again before creating the audio model", async () => {
    const { ai, preferences } = setup("smartHybrid", { cloudAudio: true }, {
      ready: async () => {
        await preferences.update({ privacyMode: "private" });
        return {} as FirebaseApp;
      },
    });
    await expect(ai.transcribe(clip())).rejects.toMatchObject({ kind: "consent-required" });
    expect(sdk.models).toHaveLength(0);
  });

  it("uses a separate cloud-only instance; audio never reaches the hybrid model", async () => {
    sdk.respond = (params) => reply(params.mode === "only_in_cloud" ? " Would you like tea? " : VALID, sourceFor(params.mode));
    const { ai, emitted } = setup("smartHybrid", { cloudText: true, cloudAudio: true });
    await ai.generateReplies(ctx);
    const result = await ai.transcribe(clip());
    expect(result).toMatchObject({ text: "Would you like tea?", route: "cloud-audio" });

    const [hybrid, audio] = sdk.models;
    expect(hybrid!.params.mode).toBe("prefer_on_device");
    expect(audio!.params).toEqual({ mode: "only_in_cloud", inCloudParams: { model: "gemini-4-hydrogen" } });
    expect(JSON.stringify(allRequests([hybrid!]))).not.toContain("inlineData");
    expect(audio!.generateContent.mock.calls[0]![0]).toEqual([
      { type: "text", text: expect.stringContaining("Transcribe the speech in this audio exactly.") },
      { type: "inlineData", inlineData: { mimeType: "audio/webm", data: btoa("audio-bytes") } },
    ]);
    expect(emitted.at(-1)).toEqual({
      type: "audio-transcription",
      route: "cloud-audio",
      latencyMs: expect.any(Number),
      ok: true,
    });
  });

  it("keeps the A14 fast path off unless enabled and both consents are on", async () => {
    sdk.respond = () => reply('{"transcript": "Tea?", "suggestions": ["Yes, please.", "No."]}', "in_cloud");
    const off = setup("cloudEnhanced", { cloudText: true, cloudAudio: true });
    await expect(off.ai.transcribeWithReplies(clip())).rejects.toMatchObject({ kind: "consent-required" });

    const textOnly = setup("smartHybrid", { cloudAudio: true }, { fastPath: true });
    await expect(textOnly.ai.transcribeWithReplies(clip())).rejects.toMatchObject({ kind: "consent-required" });
    expect(sdk.models).toHaveLength(0);

    const on = setup("smartHybrid", { cloudText: true, cloudAudio: true }, { fastPath: true });
    const result = await on.ai.transcribeWithReplies(clip());
    expect(result.transcript.text).toBe("Tea?");
    expect(result.replies).toMatchObject({ suggestions: ["Yes, please.", "No."], inferenceSource: "IN_CLOUD" });
    expect(sdk.models.map((m) => m.params.mode)).toEqual(["only_in_cloud"]);
  });
});

it("predicts a single word from the heard question and unfinished reply using the private model", async () => {
  sdk.respond = (params) => reply('{"suggestions":["tea","Tea","tea please","coffee"]}', sourceFor(params.mode));
  const { ai } = setup("private");
  const result = await ai.predictNextWords("Would you like tea or coffee?", "I'd like t");
  expect(result).toMatchObject({ suggestions: ["tea"], inferenceSource: "ON_DEVICE" });
  expect(sdk.models.at(-1)?.generateContent.mock.calls[0]?.[0]).toContain(JSON.stringify({
    question: "Would you like tea or coffee?", draft: "I'd like t",
  }));
  const cloud = setup("cloudEnhanced", { cloudAudio: true });
  await expect(cloud.ai.predictNextWords("Tea?", "")).rejects.toMatchObject({ kind: "consent-required" });
});
