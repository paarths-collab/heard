import type { NewPhrase } from "../contracts/phrase";
import { SEED_PHRASES } from "../contracts/fakes/InMemoryPhraseRepo";

export const essentialPhrases: readonly NewPhrase[] = [
  // Home cards are directly selectable. Leave keyboard codes free for personal messages.
  ...SEED_PHRASES.map(({ text, category, pinned, displayOrder }) => ({
    text,
    category,
    pinned,
    displayOrder,
  })),
  { text: "Yes", category: "essentials", pinned: true, displayOrder: 4 },
  { text: "No", category: "essentials", pinned: true, displayOrder: 5 },
];
