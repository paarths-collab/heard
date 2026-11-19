// Comparison keys only. Callers retain the original text for display and speech.
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/[\p{P} ]+$/u, "");
}

export function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replaceAll("’", "'")
      .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:'[\p{L}\p{M}\p{N}]+)*/gu) ?? []
  );
}

export function initialsOf(sentence: string): string {
  return words(sentence)
    .map((word) => String.fromCodePoint(word.codePointAt(0)!))
    .join("");
}

// After a shared prefix, only the first mismatch can start a single edit.
function oneEditApart(left: string[], right: string[]): boolean {
  if (left.length > right.length) return oneEditApart(right, left);
  if (right.length - left.length > 1) return false;
  let i = 0;
  while (i < left.length && left[i] === right[i]) i++;
  if (left.length < right.length) {
    return left.slice(i).join("") === right.slice(i + 1).join("");
  }
  if (left.slice(i + 1).join("") === right.slice(i + 1).join("")) return true;
  return (
    left[i] === right[i + 1] &&
    left[i + 1] === right[i] &&
    left.slice(i + 2).join("") === right.slice(i + 2).join("")
  );
}

export function matchesInitials(
  sentence: string,
  abbr: string,
  { allowTypo = false } = {},
): boolean {
  const query = abbr.trim().toLowerCase();
  if (!/^[\p{L}\p{N}]+$/u.test(query)) return false;
  const initials = initialsOf(sentence);
  return (
    initials === query ||
    (allowTypo &&
      [...query].length >= 5 &&
      oneEditApart([...initials], [...query]))
  );
}

export function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
