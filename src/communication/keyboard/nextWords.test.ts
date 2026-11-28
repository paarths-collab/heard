import { expect, it } from "vitest";
import { insertWord, spokenChoices, validNextWords } from "./nextWords";

it("completes a partial word and keeps previous words and punctuation", () => {
  expect(insertWord("I'd like t", "tea")).toBe("I'd like tea ");
  expect(insertWord("Tea,", "please")).toBe("Tea, please ");
  expect(insertWord("", "No")).toBe("No ");
  expect(
    validNextWords(["thanks", "Thanks", "no", "thank you", "that's"], "th"),
  ).toEqual(["thanks", "that's"]);
  expect(spokenChoices("Would you like tea or coffee?")).toEqual([
    "tea",
    "coffee",
  ]);
  expect(spokenChoices("What would you like?")).toEqual([]);
});
