import { expect, it } from "vitest";
import { textPages } from "./PagedText";

it("presents every character in bounded pages, including emoji and long words", () => {
  for (const text of [
    "",
    "tea ".repeat(150),
    "🌻".repeat(220),
    "x".repeat(210),
  ]) {
    const pages = textPages(text);
    expect(pages.join("")).toBe(text);
    expect(pages.every((page) => Array.from(page).length <= 100)).toBe(true);
  }
});
