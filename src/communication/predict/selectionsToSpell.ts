import { digitGroups, letterGroups } from "../keyboard/groups";

/** Count typing selections from the compact keyboard, returning after each character. */
export function selectionsToSpell(text: string): number {
  let selections = 0;
  for (const char of text) {
    if (/\s/u.test(char)) {
      selections += 3; // Message controls, Editing, Space.
      continue;
    }
    if (!/^[a-z0-9]$/i.test(char)) continue;
    const key = char.toUpperCase();
    const letterGroup = letterGroups.findIndex((group) => group.includes(key));
    if (letterGroup >= 0) {
      const group = letterGroups[letterGroup]!;
      const singleton = group.length % 3 === 1 && group.endsWith(key);
      selections += (singleton ? 3 : 4) + Number(letterGroup >= 2);
      continue;
    }
    const digitGroup = digitGroups.findIndex((group) => group.includes(char));
    if (digitGroup >= 0) {
      const singleton = digitGroups[digitGroup]!.length === 1;
      selections += (singleton ? 2 : 3) + Number(digitGroup >= 2);
    }
    // The keyboard has no punctuation or case-shift targets.
  }
  return selections;
}
