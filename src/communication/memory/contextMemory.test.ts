import { expect, it } from "vitest";
import type { SelectedResponse } from "../../contracts/storage";
import { CONTEXT_LIMITS, compressMemory, memoryPromptLines } from "./contextMemory";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 10, 29);
const chosen = (text: string, count: number, daysAgo: number, question = ""): SelectedResponse => ({
  text,
  count,
  lastUsedAt: now - daysAgo * DAY,
  keywords: question ? question.toLowerCase().split(" ") : undefined,
});
const profile = {
  style: "brief" as const,
  shareWithCloud: false,
  notes: [
    { id: "1", kind: "preference" as const, cues: "tea", text: "I like tea without sugar." },
    { id: "2", kind: "routine" as const, cues: "music", text: "I enjoy quiet music in the evening." },
  ],
};

it("keeps replies chosen more than once, weighting recent choices above old ones", () => {
  const memory = compressMemory(
    [
      chosen("Tea, no sugar.", 6, 1, "would you like some tea"),
      chosen("Coffee, please.", 9, 60, "would you like coffee"), // many choices, but two months ago
      chosen("Quiet music.", 2, 0, "music tonight"),
      chosen("Maybe later.", 1, 0, "walk outside"), // chosen once: not a favourite
    ],
    profile,
    now,
  );
  expect(memory.favourites).toEqual([
    { text: "Tea, no sugar.", count: 6 },
    { text: "Quiet music.", count: 2 },
    { text: "Coffee, please.", count: 9 },
  ]);
  expect(memory.preferences).toEqual(["I like tea without sugar."]);
  expect(memory.routines).toEqual(["I enjoy quiet music in the evening."]);
  expect(memory.topics[0]).toBe("tea");
  expect(memory.topics).not.toContain("would"); // filler words never become topics
  expect(memory.source).toEqual({ chosenReplies: 4, notes: 2 });
});

it("bounds the number of favourites and topics", () => {
  const many = Array.from({ length: 20 }, (_, i) => chosen(`Reply ${i}.`, 3, i, `topic${i} subject${i}`));
  const memory = compressMemory(many, { ...profile, notes: [] }, now);
  expect(memory.favourites).toHaveLength(CONTEXT_LIMITS.favourites);
  expect(memory.topics).toHaveLength(CONTEXT_LIMITS.topics);
});

it("writes prompt lines without repeating notes already in the prompt, within the size limit", () => {
  const memory = compressMemory([chosen("Tea, no sugar.", 4, 0, "tea time")], profile, now);
  const lines = memoryPromptLines(memory, ["I like tea without sugar."]);
  expect(lines[0]).toMatch(/^Memory about the user/);
  expect(lines.join("\n")).not.toContain("I like tea without sugar.");
  expect(lines.join("\n")).toContain('"I enjoy quiet music in the evening."');
  expect(lines.join("\n")).toContain('"Tea, no sugar." (4 times)');

  const long = compressMemory(
    [],
    { ...profile, notes: Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, kind: "preference" as const, cues: "x", text: "y".repeat(110) + i })) },
    now,
  );
  expect(memoryPromptLines(long).join("\n").length).toBeLessThanOrEqual(CONTEXT_LIMITS.promptChars);
});

it("adds nothing when there is nothing to remember", () => {
  expect(memoryPromptLines(compressMemory([], { ...profile, notes: [] }, now))).toEqual([]);
  expect(memoryPromptLines(undefined)).toEqual([]);
});
