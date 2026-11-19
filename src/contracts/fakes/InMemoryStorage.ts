import type { Listener, Unsubscribe } from "../common";
import type { AppEvent } from "../events";
import {
  DEFAULT_PREFERENCES,
  type EvaluationRecord,
  type EvaluationRepo,
  type LocalPreferences,
  type PreferencesRepo,
  type SelectedResponse,
  type SelectedResponsesRepo,
} from "../storage";
import { Emitter } from "./emitter";

/** {@link PreferencesRepo} held in memory, starting from {@link DEFAULT_PREFERENCES}. */
export class InMemoryPreferencesRepo implements PreferencesRepo {
  private prefs: LocalPreferences;
  private readonly emitter = new Emitter<LocalPreferences>();

  /** @param initial Fields overriding the defaults. */
  constructor(initial: Partial<LocalPreferences> = {}) {
    this.prefs = { ...DEFAULT_PREFERENCES, ...initial };
  }

  /** {@inheritDoc PreferencesRepo.get} */
  async get(): Promise<LocalPreferences> {
    return this.prefs;
  }

  /** {@inheritDoc PreferencesRepo.update} */
  async update(patch: Partial<LocalPreferences>): Promise<LocalPreferences> {
    this.prefs = { ...this.prefs, ...patch };
    this.emitter.emit(this.prefs);
    return this.prefs;
  }

  /** {@inheritDoc PreferencesRepo.subscribe} */
  subscribe(listener: Listener<LocalPreferences>): Unsubscribe {
    return this.emitter.add(listener);
  }
}

const words = (text: string): string[] =>
  text.toLowerCase().match(/[a-z0-9']+/g) ?? [];

/**
 * {@link SelectedResponsesRepo} held in memory. Ranks by words shared with
 * the question, then count, then recency.
 */
export class InMemorySelectedResponsesRepo implements SelectedResponsesRepo {
  private readonly entries = new Map<string, SelectedResponse>();

  /** {@inheritDoc SelectedResponsesRepo.record} */
  async record(text: string, question?: string): Promise<void> {
    const key = text.trim().toLowerCase();
    const existing = this.entries.get(key);
    const keywords = new Set([
      ...(existing?.keywords ?? []),
      ...(question ? words(question) : []),
    ]);
    this.entries.set(key, {
      text: existing?.text ?? text.trim(),
      count: (existing?.count ?? 0) + 1,
      lastUsedAt: Date.now(),
      keywords: [...keywords],
    });
  }

  /** {@inheritDoc SelectedResponsesRepo.topRelevant} */
  async topRelevant(question: string, n: number): Promise<SelectedResponse[]> {
    const questionWords = new Set(words(question));
    const overlap = (entry: SelectedResponse) =>
      (entry.keywords ?? []).filter((word) => questionWords.has(word)).length;
    return [...this.entries.values()]
      .sort(
        (a, b) =>
          overlap(b) - overlap(a) ||
          b.count - a.count ||
          b.lastUsedAt - a.lastUsedAt,
      )
      .slice(0, n);
  }

  /** {@inheritDoc SelectedResponsesRepo.clear} */
  async clear(): Promise<void> {
    this.entries.clear();
  }
}

/** {@link EvaluationRepo} held in memory. */
export class InMemoryEvaluationRepo implements EvaluationRepo {
  private readonly records: EvaluationRecord[] = [];

  /** {@inheritDoc EvaluationRepo.append} */
  async append(event: AppEvent): Promise<void> {
    this.records.push({ ...event, at: Date.now() });
  }

  /** {@inheritDoc EvaluationRepo.list} */
  async list(): Promise<EvaluationRecord[]> {
    return [...this.records];
  }

  /** {@inheritDoc EvaluationRepo.clear} */
  async clear(): Promise<void> {
    this.records.length = 0;
  }
}
