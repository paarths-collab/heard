import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEvent } from "../../contracts/events";
import { DEFAULT_PREFERENCES } from "../../contracts/storage";
import { createLocalStorage } from "../index";

const dbName = "test-local";
let storage: ReturnType<typeof createLocalStorage>;

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  storage = createLocalStorage(dbName);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each(["IndexedDB", "memory"])("%s repositories", (backend) => {
  beforeEach(async () => {
    if (backend === "memory") vi.stubGlobal("indexedDB", undefined);
    expect(await storage.isMemoryOnly()).toBe(backend === "memory");
  });

  it("merges patches, emits committed preferences and unsubscribes", async () => {
    const { preferences } = storage;
    expect(await preferences.get()).toEqual(DEFAULT_PREFERENCES);
    const changed = vi.fn();
    const unsubscribe = preferences.subscribe(changed);
    const updated = await preferences.update({ dwellMs: 900 });
    expect(updated).toEqual({ ...DEFAULT_PREFERENCES, dwellMs: 900 });
    expect(changed).toHaveBeenCalledWith(updated);
    unsubscribe();
    await preferences.update({ inputMethod: "switch" });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await preferences.get()).toMatchObject({
      dwellMs: 900,
      inputMethod: "switch",
    });
  });

  it("isolates personal notes, style, sharing permission and reply history by account", async () => {
    const first = createLocalStorage(backend === "memory" ? null : "account-first");
    const second = createLocalStorage(backend === "memory" ? null : "account-second");
    await first.preferences.update({ communicationProfile: { style: "brief", shareWithCloud: true, notes: [{ id: "tea", kind: "preference", cues: "tea water", text: "No sugar, please." }] } });
    await first.selectedResponses.record("Tea, please.", "tea water");
    expect((await second.preferences.get()).communicationProfile).toBeUndefined();
    expect(await second.selectedResponses.topRelevant("tea", 5)).toEqual([]);
    if (backend === "IndexedDB") {
      const restored = createLocalStorage("account-first");
      expect((await restored.preferences.get()).communicationProfile).toMatchObject({ style: "brief", shareWithCloud: true, notes: [{ text: "No sugar, please." }] });
      expect(await restored.selectedResponses.topRelevant("tea", 1)).toMatchObject([{ text: "Tea, please." }]);
    }
    await first.clearAll();
    expect((await first.preferences.get()).communicationProfile).toBeUndefined();
  });

  it("ranks by distinct keyword overlap, count, then recency", async () => {
    const { selectedResponses } = storage;
    vi.spyOn(Date, "now").mockReturnValue(1);
    await selectedResponses.record("Tea please.", "warm");
    await selectedResponses.record(" TEA   please! ", "warm");
    await selectedResponses.record("Coffee", "warm");
    await selectedResponses.record("Water", "cold drink");
    vi.mocked(Date.now).mockReturnValue(2);
    await selectedResponses.record("Cocoa", "warm");
    await selectedResponses.record("   ");
    const top = await selectedResponses.topRelevant("Cold DRINK, warm?", 3);
    expect(top.map((item) => item.text)).toEqual([
      "Water",
      "Tea please.",
      "Cocoa",
    ]);
    expect(top[1]).toMatchObject({
      count: 2,
      lastUsedAt: 1,
      keywords: ["warm"],
    });
    expect(await selectedResponses.topRelevant("", 0)).toEqual([]);
    expect(await selectedResponses.topRelevant("", -1)).toEqual([]);
    await selectedResponses.clear();
    expect(await selectedResponses.topRelevant("", 10)).toEqual([]);
  });

  it("stores exactly the metric fields and lists events in insertion order", async () => {
    const events: AppEvent[] = [
      {
        type: "ai-request",
        task: "replies",
        source: "ON_DEVICE",
        latencyMs: 12,
        ok: true,
      },
      {
        type: "audio-transcription",
        route: "cloud-audio",
        latencyMs: 34,
        ok: false,
      },
      { type: "phrase-spoken", origin: "history" },
      { type: "selection", method: "switch" },
      { type: "message-completed", selections: 2 },
    ];
    vi.spyOn(Date, "now").mockReturnValue(42);
    for (const event of events) {
      const withExtras = {
        ...event,
        prompt: "example prompt",
        transcript: "example transcript",
        at: 0,
      };
      await storage.evaluation.append(withExtras);
    }
    expect(await storage.evaluation.list()).toEqual(
      events.map((event) => ({ ...event, at: 42 })),
    );
    await storage.evaluation.clear();
    expect(await storage.evaluation.list()).toEqual([]);
  });

  it("retains the latest 5,000 events across a clear and concurrent appends", async () => {
    const { evaluation } = storage;
    await evaluation.append({ type: "message-completed", selections: 0 });
    await evaluation.clear();
    for (let start = 0; start < 5004; start += 36) {
      await Promise.all(
        Array.from({ length: 36 }, (_, i) =>
          evaluation.append({
            type: "message-completed",
            selections: start + i,
          }),
        ),
      );
    }
    const records = await evaluation.list();
    expect(records).toHaveLength(5000);
    expect(records[0]).toMatchObject({ selections: 4 });
    expect(records.at(-1)).toMatchObject({ selections: 5003 });
  });

  it("stops learning when history is disabled", async () => {
    await storage.selectedResponses.record("First selection");
    await storage.ngramModel.save("first");
    await storage.preferences.update({ historyEnabled: false });
    await storage.selectedResponses.record("Second selection");
    await storage.ngramModel.save("second");
    expect(await storage.selectedResponses.topRelevant("", 4)).toHaveLength(1);
    expect(await storage.ngramModel.load()).toBe("first");
  });

  it("clears both learned stores together and resets all stores on clearAll", async () => {
    const { preferences, selectedResponses, evaluation, ngramModel } = storage;
    expect(await ngramModel.load()).toBeNull();
    await ngramModel.save("first");
    await ngramModel.save("replacement");
    expect(await ngramModel.load()).toBe("replacement");
    await preferences.update({ displayName: "Example" });
    await selectedResponses.record("Example reply");
    await evaluation.append({ type: "selection", method: "gaze" });
    await storage.clearHistory();
    expect(await selectedResponses.topRelevant("", 4)).toEqual([]);
    expect(await ngramModel.load()).toBeNull();
    expect((await preferences.get()).displayName).toBe("Example");
    expect(await evaluation.list()).toHaveLength(1);

    await selectedResponses.record("Another reply");
    await ngramModel.save("learned again");
    const changed = vi.fn();
    preferences.subscribe(changed);
    await storage.clearAll();
    expect(changed).toHaveBeenCalledWith(DEFAULT_PREFERENCES);
    expect(await preferences.get()).toEqual(DEFAULT_PREFERENCES);
    expect(await selectedResponses.topRelevant("", 4)).toEqual([]);
    expect(await ngramModel.load()).toBeNull();
    expect(await evaluation.list()).toEqual([]);
  });
});

it("opens version 2 with five stores, restores persisted values and fills missing fields", async () => {
  await storage.preferences.update({ inputMethod: "head", dwellMs: 1100 });
  await storage.ngramModel.save("serialized counts");
  const next = createLocalStorage(dbName);
  expect(await next.preferences.get()).toMatchObject({
    inputMethod: "head",
    dwellMs: 1100,
  });
  expect(await next.ngramModel.load()).toBe("serialized counts");
  const db = await openDB(dbName);
  expect(db.version).toBe(2);
  expect([...db.objectStoreNames]).toEqual([
    "localEvaluation",
    "localPreferences",
    "ngramModel",
    "phrasePictures",
    "selectedResponses",
  ]);
  expect(await db.count("localPreferences")).toBe(1);
  expect(await db.count("ngramModel")).toBe(1);
  await db.put(
    "localPreferences",
    { consent: { cloudAudio: true } },
    "current",
  );
  expect(await next.preferences.get()).toEqual({
    ...DEFAULT_PREFERENCES,
    consent: { cloudText: false, cloudAudio: true },
  });
  db.close();
});

it("keeps concurrent updates from separate connections", async () => {
  const other = createLocalStorage(dbName);
  await Promise.all([
    storage.preferences.update({ dwellMs: 1200 }),
    other.preferences.update({ scanIntervalMs: 1600 }),
    storage.selectedResponses.record("Yes", "tea"),
    other.selectedResponses.record("Yes", "water"),
  ]);
  expect(await storage.preferences.get()).toMatchObject({
    dwellMs: 1200,
    scanIntervalMs: 1600,
  });
  expect(await other.selectedResponses.topRelevant("Tea?", 1)).toMatchObject([
    { text: "Yes", count: 2, keywords: ["tea", "water"] },
  ]);
});

it("uses session memory when the browser denies opening IndexedDB", async () => {
  vi.spyOn(indexedDB, "open").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  await storage.preferences.update({ dwellMs: 1000 });
  expect(await storage.isMemoryOnly()).toBe(true);
  expect((await storage.preferences.get()).dwellMs).toBe(1000);
  expect((await createLocalStorage(dbName).preferences.get()).dwellMs).toBe(
    1500,
  );
});

it("upgrades an existing account, isolates its pictures and erases them on a full reset", async () => {
  const legacy = await openDB(dbName, 1, {
    upgrade(db) {
      for (const name of [
        "localPreferences",
        "selectedResponses",
        "ngramModel",
        "localEvaluation",
      ])
        db.createObjectStore(name);
    },
  });
  await legacy.put("localPreferences", { dwellMs: 1100 }, "current");
  legacy.close();
  const saved = {
    kind: "phrase",
    id: "p_1",
    wording: "Play music.",
    picture: { symbol: "🎧" },
  } as const;
  await storage.phrasePictures.save(saved);
  expect((await storage.preferences.get()).dwellMs).toBe(1100);
  expect(await createLocalStorage(dbName).phrasePictures.list()).toEqual([
    saved,
  ]);
  expect(
    await createLocalStorage("another-account").phrasePictures.list(),
  ).toEqual([]);
  await storage.clearAll();
  expect(await storage.phrasePictures.list()).toEqual([]);
});
