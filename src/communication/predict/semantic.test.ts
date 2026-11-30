import { expect, it, vi } from "vitest";
import { MeaningIndex, MEANING_THRESHOLD, type Embedder } from "./semantic";
import { relevantNotes } from "./personalization";

// A fake model: each text maps to a topic axis, so "drink" and "tea" share one.
const topics: [RegExp, number][] = [
  [/drink|tea|coffee|thirsty|water/i, 0],
  [/cold|blanket|warm/i, 1],
  [/music|song|radio/i, 2],
];
function vector(text: string) {
  const v = new Float32Array(4);
  const hit = topics.find(([pattern]) => pattern.test(text));
  v[hit ? hit[1] : 3] = 1;
  return v;
}
const fake = (): Embedder & { embed: ReturnType<typeof vi.fn> } => ({
  embed: vi.fn(async (texts: readonly string[]) => texts.map(vector)),
});

it("does not start embedding or model loading when there are no candidates", async () => {
  const embedder = fake();
  const index = new MeaningIndex(embedder);
  expect(await index.relevant("Would you like tea?", [], 3)).toEqual([]);
  expect(await index.relevant("Would you like tea?", ["Tea, please."], 0)).toEqual([]);
  expect(embedder.embed).not.toHaveBeenCalled();
});

it("adds items related in meaning after keyword matches, up to the limit", async () => {
  const index = new MeaningIndex(fake());
  const items = ["Tea, no sugar.", "A warm blanket, please.", "Quiet music.", "Thank you."];
  expect(await index.relevant("Would you like a drink?", items, 3)).toEqual(["Tea, no sugar."]);
  expect(await index.relevant("Are you cold?", items, 3)).toEqual(["A warm blanket, please."]);
  // Keyword matches stay first.
  expect(await index.relevant("Quiet music or tea?", items, 3)).toEqual([
    "Quiet music.",
    "Tea, no sugar.",
  ]);
});

it("embeds each stored text once and skips the model when keywords already fill the limit", async () => {
  const embedder = fake();
  const index = new MeaningIndex(embedder);
  const items = ["Tea, no sugar.", "Quiet music."];
  await index.relevant("Something to drink?", items, 2);
  await index.relevant("Thirsty?", items, 2);
  expect(embedder.embed).toHaveBeenNthCalledWith(1, ["Something to drink?", "Tea, no sugar.", "Quiet music."]);
  expect(embedder.embed).toHaveBeenNthCalledWith(2, ["Thirsty?"]);
  await index.relevant("Tea or music?", items, 2);
  expect(embedder.embed).toHaveBeenCalledTimes(2);
});

it("falls back to keyword matching while the model is not ready or fails", async () => {
  const items = ["Tea, no sugar.", "Quiet music."];
  const notReady = new MeaningIndex({ embed: async () => null });
  expect(await notReady.relevant("Would you like a drink?", items, 2)).toEqual([]);
  const broken = new MeaningIndex({ embed: async () => { throw new Error("offline"); } });
  expect(await broken.relevant("Some tea?", items, 2)).toEqual(["Tea, no sugar."]);
  expect(await new MeaningIndex(null).relevant("Quiet music?", items, 2)).toEqual(["Quiet music."]);
});

it("ignores weak similarity below the threshold", async () => {
  const embedder: Embedder = {
    embed: async (texts) =>
      texts.map((_, i) => {
        const v = new Float32Array(2);
        // Question is [1, 0]; the item sits just under the threshold.
        if (i === 0) v[0] = 1;
        else { v[0] = MEANING_THRESHOLD - 0.01; v[1] = Math.sqrt(1 - v[0] ** 2); }
        return v;
      }),
  };
  expect(await new MeaningIndex(embedder).relevant("Hello?", ["Unrelated."], 3)).toEqual([]);
});

it("adds notes matched in meaning after keyword notes, at most three", () => {
  const profile = {
    style: "default" as const,
    shareWithCloud: false,
    notes: [
      { id: "tea", kind: "preference" as const, cues: "tea, sugar", text: "I like tea without sugar." },
      { id: "music", kind: "routine" as const, cues: "music, evening", text: "I enjoy quiet music." },
    ],
  };
  expect(relevantNotes("Would you like a drink?", profile).map((n) => n.id)).toEqual([]);
  expect(relevantNotes("Would you like a drink?", profile, new Set(["tea"])).map((n) => n.id)).toEqual(["tea"]);
  expect(relevantNotes("Some music?", profile, new Set(["tea", "music"])).map((n) => n.id)).toEqual(["music", "tea"]);
});
