import { describe, expect, it } from "vitest";
import { PhraseIndex, relevantForPrompt } from "./index";

const week = 7 * 24 * 60 * 60 * 1000;
const now = () => week * 3;

describe("phrase index", () => {
  it("puts exact initials before high-frequency prefixes and keeps the approved wording", () => {
    const index = new PhraseIndex(
      [{ text: "Please call!" }, "Please call back."],
      [
        { text: "please  call.", count: 1, lastUsedAt: week },
        { text: "Please call back", count: 10, lastUsedAt: now() },
        { text: "Please come.", count: 2, lastUsedAt: now() },
      ],
      now,
    );
    expect(index.byInitials(" PC ")).toEqual([
      { text: "Please come.", origin: "history" },
      { text: "Please call!", origin: "saved-phrase" },
      { text: "Please call back.", origin: "saved-phrase" },
    ]);
  });

  it("uses all typed words and completes the last word anywhere in a phrase", () => {
    const index = new PhraseIndex([
      "Fresh cold water?",
      "Water the flowers.",
      "Refresh the water.",
    ]);
    expect(index.byText("water fr")).toEqual([
      { text: "Fresh cold water?", origin: "saved-phrase" },
    ]);
    expect(index.byText("fres wa")).toEqual([]);
    expect(index.byText("fres ")).toEqual([]);
    expect(index.byText("fresh ")).toEqual(index.byText("fresh"));
    expect(index.byText("now")).toEqual([]);
  });

  it("halves the recency bonus each week and breaks score ties by normalized text", () => {
    const index = new PhraseIndex(
      [],
      [
        { text: "Bring water", count: 1, lastUsedAt: now() },
        { text: "Bring tea", count: 2, lastUsedAt: now() - week },
        { text: "Bring juice", count: 2, lastUsedAt: now() - 2 * week },
      ],
      now,
    );
    expect(index.byText("bring").map((s) => s.text)).toEqual([
      "Bring tea",
      "Bring water",
      "Bring juice",
    ]);
  });

  it("counts distinct context terms in text and past questions", () => {
    const index = new PhraseIndex(
      [],
      [
        { text: "Call Ann", count: 2, lastUsedAt: now() },
        { text: "Call Bo", keywords: ["family"], count: 1, lastUsedAt: now() },
      ],
      now,
    );
    expect(index.byInitials("c")[0]?.text).toBe("Call Ann");
    expect(index.byInitials("c", "Family family?")[0]?.text).toBe("Call Bo");
    expect(index.byText("call", "Bo?")[0]?.text).toBe("Call Bo");
  });

  it("handles empty input and keeps lookup results independent from the index", () => {
    const index = new PhraseIndex(["", "A blanket", "A book"]);
    expect(index.byInitials(" ")).toEqual([]);
    expect(index.byText("...")).toEqual([]);
    index.byInitials("ab")[0]!.text = "changed";
    expect(index.byInitials("ab").map((s) => s.text)).toEqual([
      "A blanket",
      "A book",
    ]);
  });
});

describe("prompt relevance", () => {
  it("returns only relevant items up to the caller's budget, with stable ties", () => {
    const phrases = [
      "Warm water",
      "Warm tea",
      "Cold water",
      "A red book",
      "More warm water",
    ];
    expect(relevantForPrompt("Is the water warm?", phrases, 3)).toEqual([
      "Warm water",
      "More warm water",
      "Warm tea",
    ]);
    expect(relevantForPrompt("The book", phrases, 5)).toEqual(["A red book"]);
    expect(relevantForPrompt("Are you?", phrases, 5)).toEqual([]);
    expect(relevantForPrompt("", phrases, 5)).toEqual([]);
    expect(relevantForPrompt("water", phrases, 0)).toEqual([]);
  });

  it("retains the selected record when its question keywords match", () => {
    const yes = {
      text: "Yes, please.",
      keywords: ["tea"],
      count: 2,
      lastUsedAt: 0,
    };
    expect(relevantForPrompt("Tea?", [{ text: "Yes." }, yes], 3)).toEqual([
      yes,
    ]);
  });
});
