import { compareText, words } from "./text";

type Counts = Map<string, number>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Context keys contain the previous zero, one, or two words. The empty key is the vocabulary. */
export class NgramModel {
  private readonly counts = new Map<string, Counts>();

  constructor(approved: readonly (string | { text: string })[] = []) {
    this.train(
      approved.map((phrase) =>
        typeof phrase === "string" ? phrase : phrase.text,
      ),
    );
  }

  /** Rebuild counts from an approved or selected corpus. */
  train(texts: readonly string[]): void {
    this.counts.clear();
    for (const text of texts) this.learn(text);
  }

  /** Add one approved phrase or confirmed selection. Never call for a displayed guess. */
  learn(text: string): void {
    for (const sentence of text.split(/[.!?\n]+/u)) {
      const tokens = words(sentence);
      for (const [i, word] of tokens.entries()) {
        for (let length = 0; length <= Math.min(i, 2); length++) {
          const context = tokens.slice(i - length, i).join(" ");
          let followers = this.counts.get(context);
          if (!followers) {
            followers = new Map();
            this.counts.set(context, followers);
          }
          followers.set(word, (followers.get(word) ?? 0) + 1);
        }
      }
    }
  }

  suggestNext(prefixText: string, n = 4): string[] {
    return this.complete("", prefixText, n);
  }

  /** prefixText contains the words preceding partialWord. Longer contexts have priority. */
  complete(partialWord: string, prefixText: string, n = 4): string[] {
    const limit = Math.floor(n);
    if (!(limit > 0)) return [];
    const partial = partialWord.trim().toLowerCase().replaceAll("’", "'");
    const context = words(prefixText.split(/[.!?\n]+/u).at(-1)!);
    const result = new Set<string>();
    for (let length = Math.min(context.length, 2); length >= 0; length--) {
      const key = context.slice(context.length - length).join(" ");
      const followers = this.counts.get(key);
      if (!followers) continue;
      const candidates = [...followers].filter(
        ([word]) => word.startsWith(partial) && !result.has(word),
      );
      candidates.sort(([a, ac], [b, bc]) => bc - ac || compareText(a, b));
      for (const [word] of candidates) {
        result.add(word);
        if (result.size === limit) return [...result];
      }
    }
    return [...result];
  }

  /** Versioned count tables for T04's opaque string store. */
  serialize(): string {
    const counts = Object.fromEntries(
      [...this.counts].map(([context, followers]) => [
        context,
        Object.fromEntries(followers),
      ]),
    );
    return JSON.stringify({ version: 1, counts });
  }

  static deserialize(serialized: string): NgramModel {
    const data: unknown = JSON.parse(serialized);
    if (!isRecord(data) || data.version !== 1 || !isRecord(data.counts)) {
      throw new Error("Unsupported n-gram model");
    }
    const model = new NgramModel();
    for (const [context, table] of Object.entries(data.counts)) {
      if (!isRecord(table)) throw new Error("Invalid n-gram table");
      const followers: Counts = new Map();
      for (const [word, count] of Object.entries(table)) {
        if (
          typeof count !== "number" ||
          !Number.isSafeInteger(count) ||
          count < 1
        ) {
          throw new Error("Invalid n-gram count");
        }
        followers.set(word, count);
      }
      model.counts.set(context, followers);
    }
    return model;
  }
}
