import type { AppEvent } from "../contracts/events";
import type { EvaluationRecord, SelectedResponse } from "../contracts/storage";

export function responseKey(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .replace(/\p{P}+$/gu, "")
    .trimEnd();
}

function words(text: string) {
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu) ?? []
  );
}

export function updatedResponse(
  text: string,
  question: string,
  previous?: SelectedResponse,
): SelectedResponse {
  const keywords = [
    ...new Set([...(previous?.keywords ?? []), ...words(question)]),
  ].sort();
  return {
    text: previous?.text ?? text.trim(),
    count: (previous?.count ?? 0) + 1,
    lastUsedAt: Date.now(),
    ...(keywords.length ? { keywords } : {}),
  };
}

export function relevantResponses(
  entries: SelectedResponse[],
  question: string,
  n: number,
) {
  const terms = new Set(words(question));
  const overlap = (entry: SelectedResponse) =>
    entry.keywords?.filter((word) => terms.has(word)).length ?? 0;
  return entries
    .sort(
      (a, b) =>
        overlap(b) - overlap(a) ||
        b.count - a.count ||
        b.lastUsedAt - a.lastUsedAt,
    )
    .slice(0, Math.max(0, n));
}

// Copy only metric fields. Runtime event objects can contain extra properties.
export function evaluationRecord(event: AppEvent): EvaluationRecord {
  const at = Date.now();
  switch (event.type) {
    case "ai-request":
      return {
        type: event.type,
        task: event.task,
        source: event.source,
        latencyMs: event.latencyMs,
        ok: event.ok,
        at,
      };
    case "audio-transcription":
      return {
        type: event.type,
        route: event.route,
        latencyMs: event.latencyMs,
        ok: event.ok,
        at,
      };
    case "phrase-spoken":
      return { type: event.type, origin: event.origin, at };
    case "selection":
      return { type: event.type, method: event.method, at };
    case "message-completed":
      return { type: event.type, selections: event.selections, at };
  }
}
