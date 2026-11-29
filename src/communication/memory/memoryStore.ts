import type { ContextMemory } from "../../contracts/ai";
import type { Services } from "../../contracts";
import { communicationProfile } from "../predict/personalization";
import { compressMemory } from "./contextMemory";

type MemoryDeps = Pick<Services, "selectedResponses" | "preferences" | "events">;

/** Upper bound on chosen replies read for compression; the store keeps far fewer. */
const READ_LIMIT = 1000;

/**
 * Keeps the compressed context memory current: it is rebuilt from the full
 * memory (chosen replies and confirmed notes) after every spoken selection
 * and every preference change, and on first use.
 */
export class ContextMemoryStore {
  private memory: ContextMemory | null = null;
  private generation = 0;
  /** The newest build still in progress, which callers wait for instead of using stale data. */
  private pending: Promise<ContextMemory> | null = null;
  private stale = true;
  private readonly listeners = new Set<(memory: ContextMemory) => void>();

  constructor(private readonly deps: MemoryDeps) {
    // A selection is recorded just before it is spoken; rebuild once it has been.
    deps.events.subscribe((event) => {
      if (event.type === "phrase-spoken") this.invalidate();
    });
    deps.preferences.subscribe(() => this.invalidate());
  }

  current(): ContextMemory | null {
    return this.memory;
  }

  onChange(listener: (memory: ContextMemory) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** The memory, rebuilt first if anything changed since the last build. */
  async latest(): Promise<ContextMemory> {
    if (this.pending) return this.pending;
    if (!this.stale && this.memory) return this.memory;
    return this.rebuild();
  }

  rebuild(): Promise<ContextMemory> {
    this.stale = false;
    const generation = ++this.generation;
    const build = (async () => {
      const prefs = await this.deps.preferences.get();
      const selections = prefs.historyEnabled
        ? await this.deps.selectedResponses.topRelevant("", READ_LIMIT).catch(() => [])
        : [];
      const memory = compressMemory(selections, communicationProfile(prefs.communicationProfile));
      // A newer build may have started meanwhile; only the latest one publishes.
      if (generation === this.generation) {
        this.memory = memory;
        for (const listener of [...this.listeners]) listener(memory);
      }
      return memory;
    })();
    const settled = build.then(
      (memory) => {
        if (generation === this.generation) this.pending = null;
        return memory;
      },
      (error) => {
        if (generation === this.generation) {
          this.pending = null;
          this.stale = true;
        }
        throw error;
      },
    );
    this.pending = settled;
    return settled;
  }

  private invalidate() {
    this.stale = true;
    void this.rebuild().catch(() => {});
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
