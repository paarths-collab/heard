import type { Phrase } from "../../contracts";
import type { Choice } from "./TileSection";

export function phraseChoices(
  phrases: Phrase[],
  select: (text: string) => void,
): Choice[] {
  return phrases.map(({ id, text, code }) => ({
    id,
    label: text,
    detail: code,
    onActivate: () => select(text),
  }));
}
