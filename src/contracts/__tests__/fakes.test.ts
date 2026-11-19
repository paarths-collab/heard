import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AIError,
  DEFAULT_PREFERENCES,
  PHRASE_CODE_PATTERN,
  type AppEvent,
  type ReplyContext,
} from "..";
import {
  FakeAIService,
  FakeSelectionController,
  FakeSpeechService,
  InMemoryConversationStore,
  InMemoryEvaluationRepo,
  InMemoryPhraseRepo,
  InMemoryPreferencesRepo,
  InMemorySelectedResponsesRepo,
  SimpleEventBus,
} from "../fakes";

const ctx: ReplyContext = {
  question: "Tea?",
  recentUtterances: [],
  phrases: [],
  selectedHistory: [],
  language: "en",
};
const abbrCtx = { recentUtterances: [], phrases: [], language: "en" as const };

afterEach(() => {
  vi.useRealTimers();
});

describe("PHRASE_CODE_PATTERN", () => {
  it("accepts q plus one or two digits only", () => {
    expect(["q1", "q9", "q42"].every((c) => PHRASE_CODE_PATTERN.test(c))).toBe(
      true,
    );
    expect(
      ["q", "q123", "Q1", "x1", "q1a"].some((c) => PHRASE_CODE_PATTERN.test(c)),
    ).toBe(false);
  });
});

describe("FakeAIService", () => {
  it("returns canned replies and alternates inference sources", async () => {
    const ai = new FakeAIService();
    const first = await ai.generateReplies(ctx);
    const second = await ai.generateReplies(ctx);
    const third = await ai.expandAbbreviation("IWGTB", abbrCtx);
    expect(first.suggestions).toHaveLength(4);
    expect([
      first.inferenceSource,
      second.inferenceSource,
      third.inferenceSource,
    ]).toEqual(["ON_DEVICE", "IN_CLOUD", "ON_DEVICE"]);
    expect(third.suggestions).toEqual(["I want to go to bed."]);
    expect(ai.calls).toEqual({ replies: 2, abbreviation: 1, transcribe: 0 });
  });

  it("caps suggestions at four", async () => {
    const ai = new FakeAIService({ replies: ["a", "b", "c", "d", "e"] });
    expect((await ai.generateReplies(ctx)).suggestions).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("injects configurable failures", async () => {
    const ai = new FakeAIService({ failWith: "network" });
    const error = await ai.generateReplies(ctx).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AIError);
    expect((error as AIError).kind).toBe("network");
    ai.failWith = null;
    await expect(ai.transcribe(new Blob())).resolves.toMatchObject({
      route: "cloud-audio",
    });
  });

  it("waits for the configured delay and honours abort", async () => {
    vi.useFakeTimers();
    const ai = new FakeAIService({ delayMs: 1000 });
    let done = false;
    const pending = ai.generateReplies(ctx).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(done).toBe(true);

    const controller = new AbortController();
    const aborted = ai
      .generateReplies(ctx, controller.signal)
      .catch((e: AIError) => e.kind);
    controller.abort();
    await expect(aborted).resolves.toBe("aborted");
  });

  it("reports model initialisation progress and status", async () => {
    const ai = new FakeAIService({ status: "downloadable" });
    const statuses: string[] = [];
    ai.onStatusChange((s) => statuses.push(s));
    const progress: number[] = [];
    await expect(
      ai.initializeLocalModel((p) => progress.push(p)),
    ).resolves.toBe("available");
    expect(progress).toEqual([0, 1]);
    expect(statuses).toEqual(["downloadable", "available"]);
  });
});

describe("FakeSpeechService", () => {
  it("logs spoken text, repeats last and reports speaking state", async () => {
    const speech = new FakeSpeechService();
    const states: boolean[] = [];
    speech.onSpeakingChange((s) => states.push(s));
    await speech.repeatLast();
    const speaking = speech.speak("Hello");
    expect(speech.isSpeaking()).toBe(true);
    await speaking;
    await speech.repeatLast();
    expect(speech.spoken).toEqual(["Hello", "Hello"]);
    expect(speech.isSpeaking()).toBe(false);
    expect(states).toEqual([true, false, true, false]);
    expect(await speech.voices()).toHaveLength(1);
    expect(await speech.verifyOfflineVoice("fake-voice")).toBe(true);
    expect(await speech.verifyOfflineVoice("other")).toBe(false);
  });
});

describe("InMemoryPhraseRepo", () => {
  it("is seeded with q1-q4 sorted by displayOrder", () => {
    const repo = new InMemoryPhraseRepo();
    expect(repo.list().map((p) => p.id)).toEqual(["q1", "q2", "q3", "q4"]);
    expect(repo.list()[0]?.text).toBe("I want to go to the washroom.");
  });

  it("uses the code as id, p_ ids otherwise, and rejects bad or duplicate codes", async () => {
    const repo = new InMemoryPhraseRepo([]);
    const base = {
      text: "Hi",
      category: "social",
      pinned: false,
      displayOrder: 0,
    } as const;
    expect((await repo.create({ ...base, code: "q7" })).id).toBe("q7");
    expect((await repo.create(base)).id).toMatch(/^p_/);
    await expect(repo.create({ ...base, code: "q7" })).rejects.toThrow(
      /already used/,
    );
    await expect(repo.create({ ...base, code: "x1" })).rejects.toThrow(
      /Invalid/,
    );
  });

  it("updates, removes, reorders and notifies subscribers", async () => {
    const repo = new InMemoryPhraseRepo();
    const seen: string[][] = [];
    const unsubscribe = repo.subscribe((list) =>
      seen.push(list.map((p) => p.id)),
    );
    await repo.update("q1", { text: "Washroom, please." });
    await repo.reorder(["q4", "q3", "q2", "q1"]);
    await repo.remove("q2");
    unsubscribe();
    await repo.remove("q3");
    expect(repo.list().map((p) => p.id)).toEqual(["q4", "q1"]);
    expect(repo.list()[1]?.text).toBe("Washroom, please.");
    expect(seen).toHaveLength(4);
    await expect(repo.update("missing", { pinned: true })).rejects.toThrow(
      /not found/,
    );
  });

  it("renames codes by replacing the record", async () => {
    const repo = new InMemoryPhraseRepo();
    const renamed = await repo.renameCode("q3", "q10");
    expect(renamed).toMatchObject({
      id: "q10",
      code: "q10",
      text: "I need help.",
    });
    const cleared = await repo.renameCode("q10", null);
    expect(cleared.id).toMatch(/^p_/);
    expect(cleared.code).toBeUndefined();
    await expect(repo.renameCode("q1", "q2")).rejects.toThrow(/already used/);
    await expect(repo.renameCode("q1", "bad")).rejects.toThrow(/Invalid/);
    expect(
      repo
        .list()
        .map((p) => p.id)
        .sort(),
    ).toEqual([cleared.id, "q1", "q2", "q4"].sort());
  });
});

describe("InMemoryPreferencesRepo", () => {
  it("starts from defaults and merges updates", async () => {
    const repo = new InMemoryPreferencesRepo();
    expect(await repo.get()).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES.privacyMode).toBe("private");
    expect(DEFAULT_PREFERENCES.consent).toEqual({
      cloudText: false,
      cloudAudio: false,
    });
    const listener = vi.fn();
    repo.subscribe(listener);
    const next = await repo.update({ dwellMs: 2000 });
    expect(next.dwellMs).toBe(2000);
    expect(next.inputMethod).toBe("pointer");
    expect(listener).toHaveBeenCalledWith(next);
  });
});

describe("InMemorySelectedResponsesRepo", () => {
  it("ranks by keyword overlap, then count", async () => {
    const repo = new InMemorySelectedResponsesRepo();
    await repo.record("Yes, please.", "Would you like tea?");
    await repo.record("No thanks.", "Are you cold?");
    await repo.record("No thanks.", "Are you hungry?");
    expect((await repo.topRelevant("More tea?", 2)).map((r) => r.text)).toEqual(
      ["Yes, please.", "No thanks."],
    );
    expect((await repo.topRelevant("Anything?", 1))[0]).toMatchObject({
      text: "No thanks.",
      count: 2,
    });
    await repo.clear();
    expect(await repo.topRelevant("tea", 3)).toEqual([]);
  });
});

describe("InMemoryEvaluationRepo and SimpleEventBus", () => {
  it("stores events from the bus with timestamps", async () => {
    const bus = new SimpleEventBus();
    const repo = new InMemoryEvaluationRepo();
    const unsubscribe = bus.subscribe((e) => void repo.append(e));
    const event: AppEvent = { type: "selection", method: "switch" };
    bus.emit(event);
    unsubscribe();
    bus.emit({ type: "message-completed", selections: 3 });
    const records = await repo.list();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject(event);
    expect(typeof records[0]?.at).toBe("number");
    await repo.clear();
    expect(await repo.list()).toEqual([]);
  });
});

describe("InMemoryConversationStore", () => {
  it("keeps the last three utterances and the last question", () => {
    const store = new InMemoryConversationStore();
    const listener = vi.fn();
    store.subscribe(listener);
    ["one", "two", "three", "four"].forEach((t, i) =>
      store.addUtterance(t, i === 3),
    );
    const state = store.getState();
    expect(state.recent.map((u) => u.text)).toEqual(["two", "three", "four"]);
    expect(state.lastQuestion).toMatchObject({ text: "four", addressed: true });
    store.clear();
    expect(store.getState()).toEqual({ lastQuestion: null, recent: [] });
    expect(listener).toHaveBeenCalledTimes(5);
  });
});

describe("FakeSelectionController", () => {
  function setup() {
    const controller = new FakeSelectionController();
    const activate = vi.fn();
    controller.registerSection({ id: "replies", label: "Replies" });
    controller.registerSection({ id: "essentials", label: "Essentials" });
    controller.registerTarget({
      id: "a",
      sectionId: "replies",
      label: "A",
      onActivate: activate,
    });
    controller.registerTarget({
      id: "b",
      sectionId: "replies",
      label: "B",
      onActivate: activate,
    });
    controller.registerTarget({
      id: "c",
      sectionId: "essentials",
      label: "C",
      onActivate: activate,
      disabled: true,
    });
    return { controller, activate };
  }

  it("navigates section first, then target, and activates only on confirm", () => {
    vi.useFakeTimers();
    const { controller, activate } = setup();
    controller.moveFocus("next");
    expect(controller.getState()).toMatchObject({
      level: "section",
      activeSectionId: "replies",
    });
    expect(controller.confirm("switch")).toBe(true);
    expect(controller.getState()).toMatchObject({
      level: "target",
      focusedTargetId: "a",
    });
    expect(activate).not.toHaveBeenCalled();
    controller.moveFocus("next");
    controller.moveFocus("next");
    expect(controller.getState().focusedTargetId).toBe("a");
    controller.moveFocus("prev");
    expect(controller.confirm("switch")).toBe(true);
    expect(activate).toHaveBeenCalledWith("switch");
    expect(controller.getTargets("replies")).toHaveLength(2);
    controller.exitSection();
    expect(controller.getState().level).toBe("section");
    controller.dispose();
  });

  it("blocks confirms during cooldown and for disabled targets", () => {
    vi.useFakeTimers();
    const { controller, activate } = setup();
    controller.focus("a");
    expect(controller.confirm("pointer")).toBe(true);
    expect(controller.confirm("pointer")).toBe(false);
    vi.advanceTimersByTime(600);
    expect(controller.confirm("pointer")).toBe(true);
    vi.advanceTimersByTime(600);
    controller.focus("c");
    expect(controller.confirm("pointer")).toBe(false);
    expect(activate).toHaveBeenCalledTimes(2);
    controller.dispose();
  });

  it("confirms after a completed dwell and not after a cancelled one", () => {
    vi.useFakeTimers();
    const { controller, activate } = setup();
    controller.beginDwell(1500, "pointer", "b");
    expect(controller.getState()).toMatchObject({
      dwellTargetId: "b",
      dwellProgress: 0,
    });
    vi.advanceTimersByTime(1000);
    controller.cancelDwell();
    vi.advanceTimersByTime(1000);
    expect(activate).not.toHaveBeenCalled();
    controller.beginDwell(1500, "pointer");
    vi.advanceTimersByTime(1500);
    expect(activate).toHaveBeenCalledWith("pointer");
    expect(controller.getState().dwellProgress).toBe(0);
    controller.unregisterTarget("b");
    expect(controller.getState().focusedTargetId).toBeNull();
    controller.dispose();
  });
});
