import type { Suggestion } from "../../contracts/ai";
import { normalize, words } from "./text";

interface ValidationOptions {
  maxChars?: number;
  maxWords?: number;
}

const wrappingQuotes =
  /^"([\s\S]*)"$|^'([\s\S]*)'$|^“([\s\S]*)”$|^‘([\s\S]*)’$/u;

function cleanSuggestion(text: string): string {
  // A list marker may be inside or outside a pair of quotes. Keep decimals such as 1.5.
  const unwrapped = text.trim().replace(wrappingQuotes, "$1$2$3$4").trim();
  const unnumbered = unwrapped.replace(/^(?:\(\d+\)|\d+[.)])(?:\s+|$)/u, "");
  return unnumbered.replace(wrappingQuotes, "$1$2$3$4").trim();
}

function validatedText(
  value: unknown,
  { maxChars = 80, maxWords = 14 }: ValidationOptions,
): string | undefined {
  if (typeof value !== "string") return;
  const text = cleanSuggestion(value);
  const count = words(text).length;
  if (count && count <= maxWords && [...text].length <= maxChars) return text;
}

export function validateSuggestions(
  texts: readonly unknown[],
  opts: ValidationOptions = {},
): string[] {
  const seen = new Set<string>();
  const result = [];
  for (const value of texts) {
    const text = validatedText(value, opts);
    if (!text) continue;
    const key = normalize(text);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
}

export type PredictionSuggestion =
  Suggestion | { text: string; origin: "ngram" };

interface SuggestionLists {
  /** Caller supplies exact saved matches in rank order. */
  saved?: readonly Suggestion[];
  ai?: readonly Suggestion[];
  ngram?: readonly { text: string; origin: "ngram" }[];
}

/** Stable within each priority group. The winning candidate retains its source and metadata. */
export function mergeSuggestions(
  lists: SuggestionLists & { ngram?: undefined },
  max?: number,
): Suggestion[];
export function mergeSuggestions(
  lists: SuggestionLists,
  max?: number,
): PredictionSuggestion[];
export function mergeSuggestions(
  lists: SuggestionLists,
  max = 4,
): PredictionSuggestion[] {
  const result = [];
  const seen = new Set<string>();
  for (const group of ["saved", "ai", "ngram"] as const) {
    for (const candidate of lists[group] ?? []) {
      if (result.length >= Math.floor(max)) return result;
      const text =
        group === "ai" ? validatedText(candidate.text, {}) : candidate.text;
      if (!text) continue;
      const key = normalize(text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push({ ...candidate, text });
    }
  }
  return result;
}
