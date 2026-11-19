// Pure helpers for scoring spike runs. Same rules as SPEC A13.

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when any of the top 4 suggestions matches any acceptable answer. */
export function isHit(suggestions: string[], acceptable: string[]): boolean {
  const wanted = new Set(acceptable.map(normalise));
  return suggestions.slice(0, 4).some((s) => wanted.has(normalise(s)));
}

/** Nearest-rank percentile, p in 0..100. Returns NaN for an empty list. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1] ?? Number.NaN;
}

export interface ParsedSuggestions {
  suggestions: string[];
  /** Raw text was valid JSON of the required shape (code fences allowed but noted). */
  jsonOk: boolean;
  fenced: boolean;
}

export function parseSuggestions(raw: string): ParsedSuggestions {
  const trimmed = raw.trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const fenced = unfenced !== trimmed;
  try {
    const value: unknown = JSON.parse(unfenced);
    if (
      typeof value === "object" &&
      value !== null &&
      Array.isArray((value as { suggestions?: unknown }).suggestions)
    ) {
      const list = (value as { suggestions: unknown[] }).suggestions.filter(
        (s): s is string => typeof s === "string" && s.trim() !== "",
      );
      return { suggestions: list, jsonOk: true, fenced };
    }
  } catch {
    // fall through to numbered list
  }
  const list = trimmed
    .split("\n")
    .map((line) => line.match(/^\s*(?:\d+[.)]|[-*])\s+(.+)$/)?.[1]?.trim())
    .filter((s): s is string => Boolean(s));
  return { suggestions: list, jsonOk: false, fenced };
}

/** Word error rate (Levenshtein over normalised words). */
export function wordErrorRate(reference: string, hypothesis: string): number {
  const ref = normalise(reference).split(" ").filter(Boolean);
  const hyp = normalise(hypothesis).split(" ").filter(Boolean);
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1;
  let prev = Array.from({ length: hyp.length + 1 }, (_, j) => j);
  for (let i = 1; i <= ref.length; i++) {
    const row = [i];
    for (let j = 1; j <= hyp.length; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      row[j] = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = row;
  }
  return (prev[hyp.length] ?? 0) / ref.length;
}
