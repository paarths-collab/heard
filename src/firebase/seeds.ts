import type { NewPhrase } from "../contracts/phrase";
import { SEED_PHRASES } from "../contracts/fakes/InMemoryPhraseRepo";

export const essentialPhrases: readonly NewPhrase[] = [
  ...SEED_PHRASES,
  { text: "Yes", category: "essentials", pinned: true, displayOrder: 4 },
  { text: "No", category: "essentials", pinned: true, displayOrder: 5 },
];
