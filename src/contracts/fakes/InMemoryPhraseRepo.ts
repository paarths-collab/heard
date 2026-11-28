import type { Listener, Unsubscribe } from "../common";
import {
  PHRASE_CODE_PATTERN,
  type NewPhrase,
  type Phrase,
  type PhraseRepo,
  type PhraseUpdate,
} from "../phrase";
import { Emitter } from "./emitter";

/** Seed shortcuts q1–q4 (q1–q3 from spec §6; q4 chosen by T01). */
export const SEED_PHRASES: readonly NewPhrase[] = [
  {
    code: "q1",
    text: "I want to go to the washroom.",
    category: "essentials",
    pinned: true,
    displayOrder: 0,
  },
  {
    code: "q2",
    text: "Please adjust my pillow.",
    category: "essentials",
    pinned: true,
    displayOrder: 1,
  },
  {
    code: "q3",
    text: "I need help.",
    category: "essentials",
    pinned: true,
    displayOrder: 2,
  },
  {
    code: "q4",
    text: "Thank you.",
    category: "essentials",
    pinned: true,
    displayOrder: 3,
  },
];

/**
 * {@link PhraseRepo} held in memory, following the A8 ID rules: phrases with
 * a code use it as `id`, others get a `p_` ID.
 */
export class InMemoryPhraseRepo implements PhraseRepo {
  private readonly phrases = new Map<string, Phrase>();
  private readonly emitter = new Emitter<Phrase[]>();
  private nextId = 1;

  /** @param seed Initial phrases. Defaults to {@link SEED_PHRASES}. */
  constructor(seed: readonly NewPhrase[] = SEED_PHRASES) {
    for (const input of seed) {
      const phrase = this.build(input);
      this.phrases.set(phrase.id, phrase);
    }
  }

  /** Current phrases sorted by `displayOrder`. */
  list(): Phrase[] {
    return [...this.phrases.values()].sort(
      (a, b) => a.displayOrder - b.displayOrder,
    );
  }

  /** Calls `listener` immediately and after every change. */
  subscribe(listener: Listener<Phrase[]>): Unsubscribe {
    listener(this.list());
    return this.emitter.add(listener);
  }

  /** {@inheritDoc PhraseRepo.create} */
  async create(input: NewPhrase): Promise<Phrase> {
    const phrase = this.build(input);
    this.phrases.set(phrase.id, phrase);
    this.changed();
    return phrase;
  }

  /** {@inheritDoc PhraseRepo.update} */
  async update(id: string, patch: PhraseUpdate): Promise<void> {
    const phrase = this.get(id);
    this.phrases.set(id, { ...phrase, ...patch, updatedAt: Date.now() });
    this.changed();
  }

  /** {@inheritDoc PhraseRepo.remove} */
  async remove(id: string): Promise<void> {
    this.get(id);
    this.phrases.delete(id);
    this.changed();
  }

  /** {@inheritDoc PhraseRepo.renameCode} */
  async renameCode(id: string, newCode: string | null): Promise<Phrase> {
    const old = this.get(id);
    if (newCode !== null && newCode !== old.code) this.checkCode(newCode);
    const input: NewPhrase = {
      ...(old.photo ? { photo: old.photo } : {}),
        text: old.text,
      category: old.category,
      pinned: old.pinned,
      displayOrder: old.displayOrder,
      ...(newCode === null ? {} : { code: newCode }),
    };
    this.phrases.delete(id);
    const phrase = this.build(input);
    this.phrases.set(phrase.id, phrase);
    this.changed();
    return phrase;
  }

  /** {@inheritDoc PhraseRepo.reorder} */
  async reorder(orderedIds: string[]): Promise<void> {
    orderedIds.forEach((id, index) => {
      const phrase = this.get(id);
      this.phrases.set(id, {
        ...phrase,
        displayOrder: index,
        updatedAt: Date.now(),
      });
    });
    this.changed();
  }

  private build(input: NewPhrase): Phrase {
    if (input.code !== undefined) this.checkCode(input.code);
    const id = input.code ?? `p_${this.nextId++}`;
    return { ...input, id, updatedAt: Date.now() };
  }

  private checkCode(code: string): void {
    if (!PHRASE_CODE_PATTERN.test(code)) {
      throw new Error(`Invalid phrase code: ${code}`);
    }
    if (this.phrases.has(code)) {
      throw new Error(`Phrase code already used: ${code}`);
    }
  }

  private get(id: string): Phrase {
    const phrase = this.phrases.get(id);
    if (!phrase) throw new Error(`Phrase not found: ${id}`);
    return phrase;
  }

  private changed(): void {
    this.emitter.emit(this.list());
  }
}
