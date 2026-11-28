import type { AppEvent } from "../contracts/events";
import type { EvaluationRecord, SelectedResponse } from "../contracts/storage";
import { relevantForPrompt } from "../communication/predict/PhraseIndex";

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
  const byUse = [...entries].sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt);
  // Ignore conversational filler before taking the limit. Otherwise three
  // frequent "would you" answers can hide a genuinely relevant selection.
  const relevant = relevantForPrompt(question, byUse, byUse.length);
  const included = new Set(relevant);
  return [...relevant, ...byUse.filter((entry) => !included.has(entry))]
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
