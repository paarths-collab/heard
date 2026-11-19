import { expect, it } from "vitest";
import { InMemoryPhraseRepo } from "../../contracts/fakes";
import { buildKeyboardIndex, localCandidates } from "./predictions";

const phrases = new InMemoryPhraseRepo().list();

it("requires an exact shortcut code and uses the current approved wording", () => {
  const phrase = { ...phrases[0]!, code: "q12", text: "Please call Jo." };
  const index = buildKeyboardIndex([phrase], []);
  expect(localCandidates("q12", index)).toEqual([
    { label: "q12 · Please call Jo.", text: phrase.text },
  ]);
  for (const input of ["", "q1", "q123", "q12x", "12"])
    expect(localCandidates(input, index)).toEqual([]);
});

it("ranks initials and next words using selection frequency and preserves the typed prefix", () => {
  const index = buildKeyboardIndex(phrases, [
    { text: "I want water", count: 4, lastUsedAt: 0 },
    { text: "I want rest", count: 1, lastUsedAt: 0 },
  ]);
  expect(localCandidates("iw", index)[0]?.text).toBe("I want water");
  expect(localCandidates("I  want ", index)[0]).toEqual({
    label: "water",
    text: "I  want water",
  });
  expect(localCandidates("I  want re", index)).toEqual([
    { label: "rest", text: "I  want rest" },
  ]);
  expect(localCandidates("I want zz", index)).toEqual([]);
});
