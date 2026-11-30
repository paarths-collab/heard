import { expect, it, vi } from "vitest";
import type { SelectedResponse } from "../../contracts";
import {
  InMemoryPreferencesRepo,
  InMemorySelectedResponsesRepo,
  SimpleEventBus,
} from "../../contracts/fakes";
import { ContextMemoryStore } from "./memoryStore";

function setup(historyEnabled = true) {
  const deps = {
    selectedResponses: new InMemorySelectedResponsesRepo(),
    preferences: new InMemoryPreferencesRepo({ historyEnabled }),
    events: new SimpleEventBus(),
  };
  return { deps, store: new ContextMemoryStore(deps) };
}

it("builds from the current full memory on every request, and after each spoken selection", async () => {
  const { deps, store } = setup();
  expect((await store.latest()).favourites).toEqual([]);
  await deps.selectedResponses.record("Tea, no sugar.", "Would you like tea?");
  await deps.selectedResponses.record("Tea, no sugar.", "Some tea?");
  expect((await store.latest()).favourites).toEqual([{ text: "Tea, no sugar.", count: 2 }]);
  const seen: number[] = [];
  store.onChange((memory) => seen.push(memory.favourites.length));
  deps.events.emit({ type: "phrase-spoken", origin: "device-ai" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(seen).toEqual([1]);
  expect(store.current()?.topics).toContain("tea");
});

it("rebuilds when a confirmed note changes, and notifies listeners", async () => {
  const { deps, store } = setup();
  await store.latest();
  const seen: string[][] = [];
  store.onChange((memory) => seen.push(memory.preferences));
  await deps.preferences.update({
    communicationProfile: {
      style: "default",
      shareWithCloud: false,
      notes: [{ id: "1", kind: "preference", cues: "tea", text: "I like tea without sugar." }],
    },
  });
  expect((await store.latest()).preferences).toEqual(["I like tea without sugar."]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(seen.at(-1)).toEqual(["I like tea without sugar."]);
});

it("leaves chosen replies out while reply learning is off", async () => {
  const { deps, store } = setup(false);
  await deps.selectedResponses.record("Tea, no sugar.", "tea");
  await deps.selectedResponses.record("Tea, no sugar.", "tea");
  const memory = await store.rebuild();
  expect(memory.favourites).toEqual([]);
  expect(memory.source.chosenReplies).toBe(0);
});

it("never returns a deleted reply after history is cleared, even with an earlier build in flight", async () => {
  const { deps, store } = setup();
  await deps.selectedResponses.record("Tea, no sugar.", "tea");
  await deps.selectedResponses.record("Tea, no sugar.", "tea");
  const previous = await deps.selectedResponses.topRelevant("", 1);
  const delayedRead = Promise.withResolvers<SelectedResponse[]>();
  const lookup = vi.spyOn(deps.selectedResponses, "topRelevant").mockReturnValueOnce(delayedRead.promise);
  const slow = store.latest();
  await Promise.resolve();
  expect(lookup).toHaveBeenCalledTimes(1);
  await deps.selectedResponses.clear();
  const fresh = await store.latest();
  delayedRead.resolve(previous);
  expect(await slow).toBe(fresh);
  expect(fresh.favourites).toEqual([]);
  expect(store.current()?.favourites).toEqual([]);
});
