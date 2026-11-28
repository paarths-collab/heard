import type {
  CommunicationProfile,
  SelectedResponse,
} from "../../contracts/storage";
import type { Suggestion } from "../../contracts/ai";
import { relevantForPrompt } from "./PhraseIndex";
import { normalize, words } from "./text";

export const MAX_PERSONAL_NOTES = 6;
export const styleLabels = {
  default: "Everyday",
  brief: "Brief",
  warm: "Warm",
};

const clean = (value: unknown, limit: number) =>
  typeof value === "string"
    ? Array.from(value.trim().replace(/\s+/gu, " ")).slice(0, limit).join("")
    : "";

/** Bound persisted data too: older or imported preferences need not match TS. */
export function communicationProfile(
  value?: CommunicationProfile,
): CommunicationProfile {
  const seen = new Set<string>();
  const notes: CommunicationProfile["notes"] = [];
  for (const note of Array.isArray(value?.notes) ? value.notes : []) {
    if (!note || (note.kind !== "preference" && note.kind !== "routine"))
      continue;
    const id = clean(note.id, 80);
    const text = clean(note.text, 120);
    const cues = clean(note.cues, 60);
    if (!id || !text || !cues || seen.has(id)) continue;
    seen.add(id);
    notes.push({ id, text, cues, kind: note.kind });
    if (notes.length === MAX_PERSONAL_NOTES) break;
  }
  return {
    style:
      value?.style === "brief" || value?.style === "warm"
        ? value.style
        : "default",
    shareWithCloud: value?.shareWithCloud === true,
    notes,
  };
}

/** Cues make relevance inspectable; no semantic or diagnostic claims. */
export function relevantNotes(
  question: string,
  profile: CommunicationProfile,
  /** Notes found related in meaning, on this device; added after keyword matches. */
  byMeaning: ReadonlySet<string> = new Set(),
) {
  const byKeyword = relevantForPrompt(
    question,
    profile.notes.map((note) => ({ text: note.cues, note })),
    3,
  ).map(({ note }) => note);
  const extra = profile.notes.filter(
    (note) => byMeaning.has(note.id) && !byKeyword.includes(note),
  );
  return [...byKeyword, ...extra].slice(0, 3);
}

/** Conservative guard for explicit unavailable items, not a general contradiction detector. */
export function replyAvailable(question: string, reply: string): boolean {
  const unavailable = [
    ...question
      .toLowerCase()
      .matchAll(
        /\b(?:out of|don['’]t have|do not have)\s+(?:any\s+)?([\p{L}\p{N}]+)/gu,
      ),
    ...question
      .toLowerCase()
      .matchAll(/\b([\p{L}\p{N}]+)\s+is\s+(?:unavailable|not available)/gu),
  ].flatMap((match) => match[1] ? [match[1]] : []);
  const terms = new Set(words(reply));
  return !unavailable.some((term) => terms.has(term));
}

/** Preserve room for alternatives. Approved duplicates keep their source badge. */
export function personalReplies(
  question: string,
  saved: Suggestion[],
  selected: SelectedResponse[],
): Suggestion[] {
  // `selected` is already chosen for relevance, by keyword or by meaning.
  const history = selected.slice(0, 3);
  const candidates = [
    ...history.map((entry): Suggestion => ({
      text: entry.text,
      origin: saved.some((s) => normalize(s.text) === normalize(entry.text))
        ? "saved-phrase"
        : "history",
      selectionCount: entry.count,
    })),
    ...saved,
  ];
  const seen = new Set<string>();
  return candidates
    .filter((item) => {
      const key = normalize(item.text);
      if (seen.has(key) || !replyAvailable(question, item.text)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);
}
