/** Count typing selections from the A2 main screen, returning there after each character. */
export function selectionsToSpell(text: string): number {
  let selections = 0;
  for (const char of text.toLowerCase()) {
    if (/\s/u.test(char))
      selections += 2; // Actions row, Space.
    else if (/[gn9]/u.test(char))
      selections += 3; // Row, group or Numbers, singleton.
    else if (/[a-z0-8]/u.test(char)) selections += 4; // Row, group or Numbers, sub-panel, character.
    // The keyboard has no punctuation or case-shift targets.
  }
  return selections;
}
