const word = /^[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*$/u;
const finalFragment = /[\p{L}\p{N}'’-]+$/u;

export function validNextWords(options: string[], draft: string): string[] {
  const prefix = (draft.match(finalFragment)?.[0] ?? "").toLowerCase();
  const seen = new Set<string>();
  const words: string[] = [];
  for (const option of options) {
    const value = option.trim();
    const lower = value.toLowerCase();
    if (
      value.length > 40 ||
      !word.test(value) ||
      !lower.startsWith(prefix) ||
      seen.has(lower)
    )
      continue;
    seen.add(lower);
    words.push(value);
    if (words.length === 4) break;
  }
  return words;
}

export function insertWord(draft: string, word: string): string {
  const before = draft.replace(finalFragment, "");
  const separator = before && !/\s$/u.test(before) ? " " : "";
  return before + separator + word + " ";
}

/** Keep explicitly offered one-word alternatives available without a model. */
export function spokenChoices(question: string): string[] {
  const pair = question.match(
    /([\p{L}\p{N}'’-]+)\s+or\s+([\p{L}\p{N}'’-]+)(?=[?.!]?\s*$)/iu,
  );
  return pair ? pair.slice(1) : [];
}
