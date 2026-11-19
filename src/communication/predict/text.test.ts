import { describe, expect, it } from "vitest";
import {
  initialsOf,
  matchesInitials,
  normalize,
  selectionsToSpell,
} from "./index";

describe("comparison keys", () => {
  it("lowercases, trims, collapses whitespace and removes trailing punctuation only", () => {
    expect(normalize(" \n I'M\tready,  thank YOU … ! ")).toBe(
      "i'm ready, thank you",
    );
    expect(normalize("…?!")).toBe("");
    expect(normalize("")).toBe("");
  });

  it("takes one initial per word, including contractions, numbers and accented letters", () => {
    expect(initialsOf("“I'm”   ready—you’re on-call, 24 hours!")).toBe(
      "iryoc2h",
    );
    expect(initialsOf("Écoute 𐐀…")).toBe("é𐐨");
    expect(initialsOf("!!!")).toBe("");
  });
});

describe("abbreviation validation", () => {
  const phrase = "I want to go to bed.";

  it("uses literal initials by default and accepts iwgtb under one-edit matching", () => {
    expect(initialsOf(phrase)).toBe("iwtgtb");
    expect(matchesInitials(phrase, " IWTGTB ")).toBe(true);
    expect(matchesInitials(phrase, "iwgtb")).toBe(false);
    expect(matchesInitials(phrase, "iwgtb", { allowTypo: true })).toBe(true);
    expect(
      matchesInitials("I want to go to the bed.", "iwgtb", { allowTypo: true }),
    ).toBe(false);
  });

  it.each(["iwtgt", "iwtgtbb", "ixtgtb", "iwtgbt", "witgtb"])(
    "accepts one edit in %s",
    (abbr) => {
      expect(matchesInitials(phrase, abbr, { allowTypo: true })).toBe(true);
    },
  );

  it.each(["iwtgtbbx", "ixtgxb", "bwtgti", "wtgt", "iw gt", "", "!"])(
    "rejects %s",
    (abbr) => {
      expect(matchesInitials(phrase, abbr, { allowTypo: true })).toBe(false);
    },
  );

  it("requires five typed initials before tolerating even a single edit", () => {
    expect(matchesInitials("Will you help me?", "wyhm")).toBe(true);
    expect(
      matchesInitials("Will you help me?", "wyhx", { allowTypo: true }),
    ).toBe(false);
    expect(matchesInitials("", "")).toBe(false);
  });
});

it("counts row selection for each A2 character, including singleton shortcuts and spaces", () => {
  expect(selectionsToSpell(" Ab G N 9.")).toBe(4 * 2 + 3 * 3 + 2 * 4);
  expect(selectionsToSpell("Q10")).toBe(12);
  expect(selectionsToSpell("abcdefghijklmnopqrstuvwxyz")).toBe(24 * 4 + 2 * 3);
  expect(selectionsToSpell("I want to go to bed.")).toBe(
    12 * 4 + 2 * 3 + 5 * 2,
  );
  expect(selectionsToSpell("")).toBe(0);
  expect(selectionsToSpell("…!")).toBe(0);
});
