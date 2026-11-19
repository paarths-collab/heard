import { describe, expect, it } from "vitest";
import { mergeSuggestions, validateSuggestions } from "./index";

describe("AI output validation", () => {
  it("strips list numbers and quote pairs while preserving display case, punctuation and decimals", () => {
    expect(
      validateSuggestions([
        "1. “Yes, please!”",
        '"2) No, thank you."',
        "(3) 'I’m ready.'",
        "‘Later?’",
        "1.5 cups.",
      ]),
    ).toEqual([
      "Yes, please!",
      "No, thank you.",
      "I’m ready.",
      "Later?",
      "1.5 cups.",
    ]);
  });

  it("drops malformed, empty and duplicate replies after cleaning", () => {
    expect(
      validateSuggestions([
        false,
        null,
        {},
        "  ",
        "...",
        ' "" ',
        "1.",
        "Go  now!",
        " go\tNOW.",
      ]),
    ).toEqual(["Go  now!"]);
    expect(validateSuggestions([])).toEqual([]);
  });

  it("applies inclusive character and word limits, with overrides", () => {
    const fourteenWords = Array(14).fill("go").join(" ");
    expect(
      validateSuggestions([
        "a".repeat(80),
        "b".repeat(81),
        fourteenWords,
        fourteenWords + " on",
      ]),
    ).toEqual(["a".repeat(80), fourteenWords]);
    expect(
      validateSuggestions(["1. 'Go'", "Yes", "I go"], {
        maxChars: 2,
        maxWords: 1,
      }),
    ).toEqual(["Go"]);
    expect(validateSuggestions(["𝔸!"], { maxChars: 2 })).toEqual(["𝔸!"]);
  });
});

describe("merging suggestions", () => {
  const saved = [{ text: "Tea, please.", origin: "saved-phrase" as const }];
  const ai = [
    { text: '1. "tea, please!"', origin: "device-ai" as const },
    { text: "b".repeat(81), origin: "cloud-ai" as const },
    { text: "2. “Water.”", origin: "cloud-ai" as const, latencyMs: 153 },
    { text: "Juice?", origin: "device-ai" as const },
  ];
  const ngram = ["water", "Milk", "Coffee"].map((text) => ({
    text,
    origin: "ngram" as const,
  }));

  it("prioritizes exact saved phrases, validated AI replies, then unique word guesses", () => {
    expect(mergeSuggestions({ ngram, ai, saved })).toEqual([
      saved[0],
      { text: "Water.", origin: "cloud-ai", latencyMs: 153 },
      ai[3],
      ngram[1],
    ]);
    expect(ai[2]?.text).toBe("2. “Water.”");
    expect(mergeSuggestions({ ai, ngram, saved }, 1)).toEqual(saved);
  });

  it("honors empty inputs and a custom page size, preserving approved long phrases", () => {
    expect(mergeSuggestions({})).toEqual([]);
    expect(mergeSuggestions({ ai }, 0)).toEqual([]);
    const saved = [
      { text: "!", origin: "saved-phrase" as const },
      { text: "a".repeat(85), origin: "saved-phrase" as const },
    ];
    expect(mergeSuggestions({ saved })).toEqual([saved[1]]);
    expect(mergeSuggestions({ ngram }, 8)).toEqual(ngram);
  });
});
