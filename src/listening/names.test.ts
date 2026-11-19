import { describe, expect, it } from "vitest";
import { editDistance, isAddressed, normalizeTranscript } from "./names";

describe("normalizeTranscript", () => {
  it("lowercases and strips accents and punctuation", () => {
    expect(normalizeTranscript("  José, would you—like TEA?! ")).toBe("jose would you like tea");
  });
});

describe("editDistance", () => {
  it("counts edits", () => {
    expect(editDistance("hannah", "hanna")).toBe(1);
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(editDistance("abc", "abcdef", 1)).toBe(2);
  });
});

describe("isAddressed", () => {
  it("matches the display name on word boundaries", () => {
    expect(isAddressed("Sam, would you like a cup of tea?", ["Sam"])).toBe(true);
    expect(isAddressed("Would you like some tea, SAM?", ["Sam"])).toBe(true);
    expect(isAddressed("The same again?", ["Sam"])).toBe(false);
    expect(isAddressed("Samuel is here", ["Sam"])).toBe(false);
  });

  it("allows one edit for names of six or more characters", () => {
    expect(isAddressed("Hanna, are you warm?", ["Hannah"])).toBe(true);
    expect(isAddressed("Margret, lunch?", ["Margaret"])).toBe(true);
    expect(isAddressed("Hana, are you warm?", ["Hannah"])).toBe(false);
  });

  it("requires an exact match for shorter names", () => {
    expect(isAddressed("Sum, tea?", ["Sam"])).toBe(false);
    expect(isAddressed("Rosie, tea?", ["Rosa"])).toBe(false);
    expect(isAddressed("Jose, tea?", ["José"])).toBe(true);
  });

  it("checks aliases and multi-word names", () => {
    expect(isAddressed("Grandma, are you hungry?", ["Margaret", "Grandma"])).toBe(true);
    expect(isAddressed("Mary Ann, are you hungry?", ["Mary Ann"])).toBe(true);
    expect(isAddressed("Mary, are you hungry?", ["Mary Ann"])).toBe(false);
  });

  it("ignores empty names", () => {
    expect(isAddressed("Hello there", ["", "  "])).toBe(false);
  });
});
