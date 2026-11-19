// Tolerant parser from the T02 decision gate "Structured output on-device":
// JSON first, numbered list second. Port of spikes/scoring.ts parseSuggestions.

function unfence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
}

function parseObject(raw: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(unfence(raw));
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    // Not JSON.
  }
}

/** Candidate strings from `{"suggestions": [...]}` or a numbered or bulleted list. */
export function parseSuggestions(raw: string): string[] {
  const list = parseObject(raw)?.suggestions;
  if (Array.isArray(list)) {
    return list.filter((s): s is string => typeof s === "string" && s.trim() !== "");
  }
  return raw
    .split("\n")
    .map((line) => line.match(/^\s*(?:\d+[.)]|[-*])\s+(.+)$/)?.[1]?.trim())
    .filter((s): s is string => Boolean(s));
}

/** Transcript and candidates from the A14 fast-path JSON, or `undefined`. */
export function parseFastPath(
  raw: string,
): { transcript: string; suggestions: string[] } | undefined {
  const value = parseObject(raw);
  if (!value || typeof value.transcript !== "string") return;
  return { transcript: value.transcript.trim(), suggestions: parseSuggestions(raw) };
}
