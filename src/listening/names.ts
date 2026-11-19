/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalizeTranscript(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Levenshtein distance, stopping early once it exceeds `limit`. */
export function editDistance(a: string, b: string, limit = Infinity): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + cost);
    }
    if (Math.min(...row) > limit) return limit + 1;
    previous = row;
  }
  return previous[b.length]!;
}

/** Names of this many letters or more tolerate one spelling difference. */
export const FUZZY_NAME_MIN_LENGTH = 6;

/**
 * True when the display name or an alias appears in the transcript on word
 * boundaries. Names of 6+ characters allow edit distance 1; shorter names
 * must match exactly. A match is not proof of who was speaking.
 */
export function isAddressed(transcript: string, names: readonly string[]): boolean {
  const words = normalizeTranscript(transcript).split(" ").filter(Boolean);
  return names.some((raw) => {
    const name = normalizeTranscript(raw);
    if (!name) return false;
    const size = name.split(" ").length;
    const fuzzy = name.replace(/ /g, "").length >= FUZZY_NAME_MIN_LENGTH;
    for (let i = 0; i + size <= words.length; i++) {
      const candidate = words.slice(i, i + size).join(" ");
      if (candidate === name) return true;
      if (fuzzy && editDistance(candidate, name, 1) <= 1) return true;
    }
    return false;
  });
}
