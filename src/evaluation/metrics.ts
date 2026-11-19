import { normalise, percentile } from "../../spikes/scoring";
import { selectionsToSpell } from "../communication/predict/selectionsToSpell";
import type { EvaluationRecord, InferenceSource } from "../contracts";
import type { Item } from "./fixture";

export type Route = "ONLY_ON_DEVICE" | "ONLY_IN_CLOUD";
export const routes: Route[] = ["ONLY_ON_DEVICE", "ONLY_IN_CLOUD"];

export interface Row {
  id: string;
  suggestions: string[];
  latencyMs: number;
  source: InferenceSource | null;
  error: "invalid-output" | null;
  // null = unreviewed, -1 = none acceptable, otherwise the accepted candidate index.
  review: number | null;
}

export interface Run {
  route: Route;
  model: string;
  startedAt: string;
  status: "complete" | "stopped" | "interrupted";
  reason: string | null;
  rows: Row[];
}

export function latency(samples: number[]) {
  if (!samples.length) return { medianMs: null, p95Ms: null };
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const medianMs =
    (sorted[middle]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2;
  return { medianMs, p95Ms: percentile(sorted, 95) };
}

export function usage(records: EvaluationRecord[]) {
  const times = {
    ON_DEVICE: [],
    IN_CLOUD: [],
    "cloud-audio": [],
    "local-speech": [],
  } as Record<InferenceSource | "cloud-audio" | "local-speech", number[]>;
  let savedPhrases = 0;
  let selections = 0;
  let messages = 0;
  for (const record of records) {
    switch (record.type) {
      case "ai-request":
        if (record.source) times[record.source].push(record.latencyMs);
        break;
      case "audio-transcription":
        times[record.route].push(record.latencyMs);
        break;
      case "phrase-spoken":
        if (record.origin === "saved-phrase") savedPhrases++;
        break;
      case "message-completed":
        selections += record.selections;
        messages++;
        break;
    }
  }
  return {
    sources: Object.entries(times).map(([source, ms]) => ({
      source,
      count: ms.length,
      ...latency(ms),
    })),
    savedPhrases,
    messages,
    selectionsPerMessage: messages ? selections / messages : null,
  };
}

export function score(item: Item, row: Row) {
  const targets =
    item.kind === "reply" ? item.acceptableReplies : [item.target];
  const suggestions = row.suggestions.slice(0, 4);
  const references = new Map(
    targets.map((target) => [normalise(target), target]),
  );
  const rank = suggestions.findIndex((text) => references.has(normalise(text)));
  const automatic =
    rank >= 0 ? references.get(normalise(suggestions[rank]!)) : undefined;
  const reviewable =
    item.kind === "reply" && !automatic && !row.error && suggestions.length > 0;
  const accepted =
    reviewable && row.review !== null && row.review >= 0
      ? suggestions[row.review]
      : undefined;
  const hit = automatic !== undefined || accepted !== undefined;
  const target = automatic ?? accepted ?? targets[0]!;
  const spelling = selectionsToSpell(target);
  const shortcut =
    item.kind === "reply" ? 1 : selectionsToSpell(item.abbreviation) + 1;
  const best = hit ? Math.min(shortcut, spelling) : spelling;
  return {
    hit,
    rank: rank < 0 ? null : rank + 1,
    reviewable,
    target,
    spelling,
    best,
    saved: spelling - best,
  };
}

export function summarize(run: Run, fixture: Item[]) {
  const replies = { hits: 0, total: 0 };
  const abbreviations = { hits: 0, total: 0 };
  let spelling = 0;
  let best = 0;
  for (const row of run.rows) {
    const item = fixture.find((item) => item.id === row.id)!;
    const result = score(item, row);
    const totals = item.kind === "reply" ? replies : abbreviations;
    totals.total++;
    if (result.hit) totals.hits++;
    spelling += result.spelling;
    best += result.best;
  }
  return {
    replies,
    abbreviations,
    ...latency(run.rows.map((row) => row.latencyMs)),
    spelling,
    best,
    saved: spelling - best,
    selectionsPerMessage: run.rows.length ? best / run.rows.length : null,
  };
}
