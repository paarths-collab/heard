import type { Suggestion } from "../../contracts/ai";
import type { SelectedResponse } from "../../contracts/storage";
import { compareText, initialsOf, normalize, words } from "./text";

type TextItem = string | { text: string; keywords?: readonly string[] };

const stopwords = new Set(
  "a am an and are as at be by can could do does for from have i in is it like me my need no not of on or please should some that the this to want was were what when where which who why will with without would yes you your".split(
    " ",
  ),
);

/** Content words of a text: lower case, without common filler words. */
export function contentWords(text: string): string[] {
  return words(text).filter((word) => !stopwords.has(word));
}

function keywords(item: TextItem): Set<string> {
  const text =
    typeof item === "string"
      ? item
      : [item.text, ...(item.keywords ?? [])].join(" ");
  return new Set(words(text).filter((word) => !stopwords.has(word)));
}

function overlap(question: Set<string>, item: Set<string>): number {
  let count = 0;
  for (const word of question) if (item.has(word)) count++;
  return count;
}

/** Pass 5 for approved phrases or 3 for selected history. Input order breaks relevance ties. */
export function relevantForPrompt<T extends TextItem>(
  question: string,
  items: readonly T[],
  n: number,
): T[] {
  const terms = keywords(question);
  return items
    .map((item) => ({ item, score: overlap(terms, keywords(item)) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, n))
    .map(({ item }) => item);
}

export const phraseRanking = {
  frequency: 1,
  recency: 2,
  keywordOverlap: 2,
  halfLifeMs: 7 * 24 * 60 * 60 * 1000,
} as const;

interface Entry {
  suggestion: Suggestion;
  key: string;
  initials: string;
  tokens: string[];
  terms: Set<string>;
  count: number;
  lastUsedAt?: number;
}

export class PhraseIndex {
  private readonly entries = new Map<string, Entry>();

  constructor(
    approved: readonly (string | { text: string })[],
    selected: readonly SelectedResponse[] = [],
    private readonly now: () => number = Date.now,
  ) {
    for (const phrase of approved)
      this.add(typeof phrase === "string" ? phrase : phrase.text);
    for (const response of selected) this.add(response.text, response);
  }

  private add(text: string, selected?: SelectedResponse) {
    const key = normalize(text);
    if (!key) return;
    let entry = this.entries.get(key);
    if (!entry) {
      entry = {
        key,
        suggestion: { text, origin: selected ? "history" : "saved-phrase" },
        initials: initialsOf(text),
        tokens: words(text),
        terms: keywords(text),
        count: 0,
      };
      this.entries.set(key, entry);
    }
    if (selected) {
      entry.count += selected.count;
      entry.lastUsedAt = Math.max(
        entry.lastUsedAt ?? -Infinity,
        selected.lastUsedAt,
      );
      for (const term of keywords(selected)) entry.terms.add(term);
    }
  }

  // Each query assigns a match tier (zero excludes the entry) before scoring.
  private ranked(
    tierFor: (entry: Entry) => number,
    context: string,
  ): Suggestion[] {
    const terms = keywords(context);
    const now = this.now();
    const matches = [];
    for (const entry of this.entries.values()) {
      const tier = tierFor(entry);
      if (!tier) continue;
      const age =
        entry.lastUsedAt === undefined
          ? Infinity
          : Math.max(0, now - entry.lastUsedAt);
      const score =
        phraseRanking.frequency * entry.count +
        phraseRanking.recency * 2 ** (-age / phraseRanking.halfLifeMs) +
        phraseRanking.keywordOverlap * overlap(terms, entry.terms);
      matches.push({ entry, tier, score });
    }
    return matches
      .sort(
        (a, b) =>
          b.tier - a.tier ||
          b.score - a.score ||
          compareText(a.entry.key, b.entry.key),
      )
      .map(({ entry }) => ({ ...entry.suggestion }));
  }

  byInitials(abbr: string, context = ""): Suggestion[] {
    const query = abbr.trim().toLowerCase();
    if (!query) return [];
    return this.ranked(
      ({ initials }) =>
        initials === query ? 2 : Number(initials.startsWith(query)),
      context,
    );
  }

  /** Match all typed words anywhere in the phrase. The last word may still be in progress. */
  byText(prefix: string, context = ""): Suggestion[] {
    const terms = words(prefix);
    if (!terms.length) return [];
    const partial = /\s$/u.test(prefix) ? undefined : terms.pop();
    return this.ranked(
      ({ tokens }) =>
        Number(
          terms.every((term) => tokens.includes(term)) &&
            (partial === undefined ||
              tokens.some((token) => token.startsWith(partial))),
        ),
      context,
    );
  }
}
