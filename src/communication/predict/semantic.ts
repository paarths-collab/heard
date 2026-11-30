import { relevantForPrompt } from "./PhraseIndex";
import { normalize } from "./text";

type TextItem = string | { text: string; keywords?: readonly string[] };
const textOf = (item: TextItem) => (typeof item === "string" ? item : item.text);

/** Turns text into unit-length vectors. Runs entirely on this device. */
export interface Embedder {
  /** `null` while the model is not ready; never waits for a download. */
  embed(texts: readonly string[]): Promise<Float32Array[] | null>;
}

/** Sentence embedding model (Apache-2.0), about 23 MB quantized, cached by the browser after first use. */
export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
/**
 * Cosine similarity a candidate needs before it counts as related in meaning.
 * Measured with this model: related question and note pairs scored 0.33 to 0.51
 * ("Are you thirsty?" and a tea note 0.41), unrelated ones about 0.05.
 */
export const MEANING_THRESHOLD = 0.3;

type Extractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: true },
) => Promise<{ data: Float32Array; dims: number[] }>;

/**
 * Loads Transformers.js lazily on first use and keeps answering `null` until
 * the model is ready, so replies never wait for a download. A failure (for
 * example offline before the first download) leaves keyword matching in charge.
 */
export class TransformersEmbedder implements Embedder {
  private extractor: Extractor | null = null;
  private loading: Promise<void> | null = null;
  private failed = false;

  private load() {
    this.loading ??= (async () => {
      try {
        const { env, pipeline } = await import("@huggingface/transformers");
        // The runtime is served from this site (scripts/copy-ort.mjs), never a CDN.
        env.backends.onnx.wasm!.wasmPaths = "/ort/";
        this.extractor = (await pipeline("feature-extraction", EMBEDDING_MODEL, {
          dtype: "q8",
        })) as unknown as Extractor;
      } catch {
        this.failed = true;
      }
    })();
    return this.loading;
  }

  async embed(texts: readonly string[]): Promise<Float32Array[] | null> {
    if (this.failed || typeof window === "undefined") return null;
    if (!this.extractor) {
      void this.load();
      return null;
    }
    const output = await this.extractor([...texts], { pooling: "mean", normalize: true });
    const size = output.dims[output.dims.length - 1]!;
    return texts.map((_, index) => output.data.slice(index * size, (index + 1) * size));
  }
}

function cosine(a: Float32Array, b: Float32Array) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * Keyword matches first, then items related in meaning, up to `n`.
 * Vectors are cached per text, so stored memories are embedded once.
 */
export class MeaningIndex {
  private readonly vectors = new Map<string, Float32Array>();

  constructor(private readonly embedder: Embedder | null) {}

  async relevant<T extends TextItem>(
    question: string,
    items: readonly T[],
    n: number,
  ): Promise<T[]> {
    if (!items.length || n <= 0) return [];
    const byKeyword = relevantForPrompt(question, items, n);
    if (!this.embedder || byKeyword.length >= n || !question.trim()) return byKeyword;
    try {
      const missing = [
        ...new Set(
          items.map(textOf).filter((text) => !this.vectors.has(normalize(text))),
        ),
      ];
      const fresh = await this.embedder.embed([question, ...missing]);
      if (!fresh) return byKeyword;
      const [query, ...rest] = fresh;
      missing.forEach((text, index) => this.vectors.set(normalize(text), rest[index]!));
      const chosen = new Set<T>(byKeyword);
      const byMeaning = items
        .filter((item) => !chosen.has(item))
        .map((item) => ({ item, score: cosine(query!, this.vectors.get(normalize(textOf(item)))!) }))
        .filter(({ score }) => score >= MEANING_THRESHOLD)
        .sort((a, b) => b.score - a.score)
        .map(({ item }) => item);
      return [...byKeyword, ...byMeaning].slice(0, Math.max(0, n));
    } catch {
      return byKeyword;
    }
  }
}

// Keyword matching only: all AI inference in the app goes through Firebase AI
// Logic, so the local Transformers.js embedder is not loaded. Tests inject one.
let shared = new MeaningIndex(null);

/** The app-wide index. */
export function meaningIndex(): MeaningIndex {
  return shared;
}

/** Replace the shared index, for tests. */
export function setMeaningIndex(index: MeaningIndex) {
  shared = index;
}
