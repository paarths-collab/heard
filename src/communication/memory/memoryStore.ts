import type { ContextMemory } from "../../contracts/ai";
import type { Services } from "../../contracts";
import { communicationProfile } from "../predict/personalization";
import { compressMemory } from "./contextMemory";

type MemoryDeps = Pick<Services, "selectedResponses" | "preferences" | "events">;

/** Upper bound on chosen replies read for compression; the store keeps far fewer. */
const READ_LIMIT = 1000;

/**
 * Builds the compressed context memory from the full memory (chosen replies
 * and confirmed notes). Every request gets a fresh build, so a deleted reply
 * can never reach a prompt. Builds also run after each spoken selection and
 * preference change, to keep the "What Heard remembers" screen current.
 */
export class ContextMemoryStore {
  private memory: ContextMemory | null = null;
  private generation = 0;
  private readonly listeners = new Set<(memory: ContextMemory) => void>();

  constructor(private readonly deps: MemoryDeps) {
    deps.events.subscribe((event) => {
      if (event.type === "phrase-spoken") void this.latest().catch(() => {});
    });
    deps.preferences.subscribe(() => void this.latest().catch(() => {}));
  }

  /** The most recent build, for display; prompts always use {@link latest}. */
  current(): ContextMemory | null {
    return this.memory;
  }

  onChange(listener: (memory: ContextMemory) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Build from the full memory as it is now. A build that started earlier and
   * finishes later never publishes over this one, so it cannot bring back data
   * deleted in between.
   */
  async latest(): Promise<ContextMemory> {
    const generation = ++this.generation;
    const prefs = await this.deps.preferences.get();
    const selections = prefs.historyEnabled
      ? await this.deps.selectedResponses.topRelevant("", READ_LIMIT).catch(() => [])
      : [];
    const memory = compressMemory(selections, communicationProfile(prefs.communicationProfile));
    if (generation === this.generation) {
      this.memory = memory;
      for (const listener of [...this.listeners]) listener(memory);
    }
    return memory;
  }

  /** Same as {@link latest}; kept for callers that ask for an explicit rebuild. */
  rebuild(): Promise<ContextMemory> {
    return this.latest();
  }
}

const stores = new WeakMap<object, ContextMemoryStore>();

/** The context memory for one set of app services. */
export function contextMemoryFor(services: MemoryDeps): ContextMemoryStore {
  let store = stores.get(services);
  if (!store) {
    store = new ContextMemoryStore(services);
    stores.set(services, store);
  }
  return store;
}
