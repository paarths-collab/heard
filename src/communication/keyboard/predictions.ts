import {
  PHRASE_CODE_PATTERN,
  type Phrase,
  type SelectedResponse,
  type Suggestion,
} from "../../contracts";
import { NgramModel, PhraseIndex } from "../predict";

export interface KeyboardCandidate {
  label: string;
  detail?: string;
  source?: Suggestion;
  text: string;
}

export function buildKeyboardIndex(
  phrases: Phrase[],
  history: SelectedResponse[],
) {
  const words = new NgramModel(phrases);
  for (const response of history) {
    for (let i = 0; i < response.count; i++) words.learn(response.text);
  }
  return { phrases, initials: new PhraseIndex(phrases, history), words };
}

export function localCandidates(
  text: string,
  { phrases, initials, words }: ReturnType<typeof buildKeyboardIndex>,
): KeyboardCandidate[] {
  if (PHRASE_CODE_PATTERN.test(text)) {
    const match = phrases.find((phrase) => phrase.code === text);
    return match
      ? [{ label: `${text} · ${match.text}`, text: match.text }]
      : [];
  }
  if (/^[a-z]+$/i.test(text)) {
    return initials.byInitials(text).map(({ text }) => ({ label: text, text }));
  }
  const boundary = text.lastIndexOf(" ") + 1;
  if (!boundary) return [];
  const before = text.slice(0, boundary);
  return words
    .complete(text.slice(boundary), before, Infinity)
    .map((word) => ({ label: word, text: before + word }));
}
