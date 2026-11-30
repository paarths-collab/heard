import { expect, it } from "vitest";
import { InMemoryPhraseRepo } from "../../../../contracts/fakes";
import { abbreviationContext } from "./context";

it("caps the conversation and personal examples, removes duplicates and excludes unrelated phrases", () => {
  const utterance = (text: string) => ({ text, at: 0, addressed: true });
  const context = {
    recent: ["First", "Second", "Third"].map(utterance),
    lastQuestion: utterance("Time for music?"),
  };
  const phrases = new InMemoryPhraseRepo(
    ["Play music.", "Have lunch.", "More music."].map((text, displayOrder) => ({
      text,
      displayOrder,
      category: "daily",
      pinned: false,
    })),
  ).list();
  expect(abbreviationContext(context, [...phrases, { ...phrases[0]!, text: "Play music!" }])).toEqual({
    language: "en",
    recentUtterances: ["Second", "Third", "Time for music?"],
    phrases: ["Play music.", "More music."],
  });
  expect(
    abbreviationContext(
      context,
      [
        ...phrases,
        ...Array.from({ length: 6 }, (_, i) => ({
          ...phrases[0]!,
          text: `Music ${i}`,
        })),
      ],
    ).phrases,
  ).toHaveLength(5);
});
