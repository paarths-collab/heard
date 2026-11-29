import type { PictureEntry } from "./phrasePictures";
import { Emitter } from "../contracts/fakes/emitter";
import { SimpleEventBus } from "../contracts/fakes/SimpleEventBus";
import type { EventBus } from "../contracts/events";
import {
  DEFAULT_PREFERENCES,
  type EvaluationRecord,
  type EvaluationRepo,
  type LocalPreferences,
  type PreferencesRepo,
  type SelectedResponse,
  type SelectedResponsesRepo,
} from "../contracts/storage";
import {
  EVENT_LIMIT,
  openLocalDatabase,
  writeStores,
  SINGLETON_KEY,
} from "./database";
import {
  evaluationRecord,
  relevantResponses,
  responseKey,
  updatedResponse,
} from "./records";

function withDefaults(current?: Partial<LocalPreferences>): LocalPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...current,
    consent: { ...DEFAULT_PREFERENCES.consent, ...current?.consent },
    fourTargetLayout: {
      ...DEFAULT_PREFERENCES.fourTargetLayout,
      ...current?.fourTargetLayout,
    },
  };
}

/** All repositories share a connection, or one session's memory when opening fails. */
export function createLocalStorage(
  name: string | null,
  initialPreferences: Partial<LocalPreferences> = {},
  /** Memory-only stores: selections restored from the same browser tab. */
  initialSelections: readonly SelectedResponse[] = [],
) {
  let connection:
    Promise<Awaited<ReturnType<typeof openLocalDatabase>> | null> | undefined;
  const database = () =>
    (connection ??= name === null
      ? Promise.resolve(null)
      : openLocalDatabase(name).catch(() => null));

  const changes = new Emitter<LocalPreferences>();
  let memoryPrefs = withDefaults(structuredClone(initialPreferences));
  const memorySelections = new Map<string, SelectedResponse>(
    initialSelections.map((entry) => [responseKey(entry.text), structuredClone(entry)]),
  );
  let memoryModel: string | null = null;
  const memoryEvents: EvaluationRecord[] = [];

  const memoryPictures = new Map<string, PictureEntry>();
  const pictureChanges = new Emitter<void>();
  const phrasePictures = {
    async list() {
      const db = await database();
      return db ? db.getAll("phrasePictures") : [...memoryPictures.values()];
    },
    async save(entry: PictureEntry) {
      const key = entry.kind === "display" ? "display" : "phrase/" + entry.id;
      const db = await database();
      if (db) await db.put("phrasePictures", entry, key);
      else memoryPictures.set(key, entry);
      pictureChanges.emit();
    },
    async remove(id: string) {
      const key = "phrase/" + id;
      const db = await database();
      if (db) await db.delete("phrasePictures", key);
      else memoryPictures.delete(key);
      pictureChanges.emit();
    },
    subscribe: (notify: () => void) => pictureChanges.add(notify),
  };

  const preferences: PreferencesRepo = {
    async get() {
      const db = await database();
      return db
        ? withDefaults(await db.get("localPreferences", SINGLETON_KEY))
        : structuredClone(memoryPrefs);
    },
    async update(patch) {
      const db = await database();
      let next: LocalPreferences;
      if (db) {
        next = await writeStores(db, ["localPreferences"], async (tx) => {
          const prefs = {
            ...withDefaults(await tx.store.get(SINGLETON_KEY)),
            ...patch,
          };
          await tx.store.put(prefs, SINGLETON_KEY);
          return prefs;
        });
      } else {
        next = { ...memoryPrefs, ...patch };
        memoryPrefs = structuredClone(next);
      }
      changes.emit(next);
      return next;
    },
    subscribe: (listener) => changes.add(listener),
  };

  const selectedResponses: SelectedResponsesRepo = {
    async record(text, question = "") {
      const key = responseKey(text);
      if (!key) return;
      const db = await database();
      if (db) {
        await writeStores(
          db,
          ["localPreferences", "selectedResponses"],
          async (tx) => {
            const prefs = await tx
              .objectStore("localPreferences")
              .get(SINGLETON_KEY);
            if (prefs?.historyEnabled === false) return;
            const store = tx.objectStore("selectedResponses");
            const previous = await store.get(key);
            await store.put(updatedResponse(text, question, previous), key);
          },
        );
      } else if (memoryPrefs.historyEnabled) {
        memorySelections.set(
          key,
          updatedResponse(text, question, memorySelections.get(key)),
        );
      }
    },
    async topRelevant(question, n) {
      const db = await database();
      const entries = db
        ? await db.getAll("selectedResponses")
        : structuredClone([...memorySelections.values()]);
      return relevantResponses(entries, question, n);
    },
    clear: clearHistory,
  };

  const ngramModel = {
    async load(): Promise<string | null> {
      const db = await database();
      return db
        ? ((await db.get("ngramModel", SINGLETON_KEY)) ?? null)
        : memoryModel;
    },
    async save(serialized: string) {
      const db = await database();
      if (db) {
        await writeStores(
          db,
          ["localPreferences", "ngramModel"],
          async (tx) => {
            const prefs = await tx
              .objectStore("localPreferences")
              .get(SINGLETON_KEY);
            if (prefs?.historyEnabled !== false) {
              await tx.objectStore("ngramModel").put(serialized, SINGLETON_KEY);
            }
          },
        );
      } else if (memoryPrefs.historyEnabled) {
        memoryModel = serialized;
      }
    },
  };

  const evaluation: EvaluationRepo = {
    async append(event) {
      const record = evaluationRecord(event);
      const db = await database();
      if (db) {
        await writeStores(db, ["localEvaluation"], async (tx) => {
          const id = await tx.store.add(record);
          // Generated keys are consecutive; deleting a key already cleared is safe.
          if (id > EVENT_LIMIT) await tx.store.delete(id - EVENT_LIMIT);
        });
      } else {
        memoryEvents.push(record);
        if (memoryEvents.length > EVENT_LIMIT) memoryEvents.shift();
      }
    },
    async list() {
      const db = await database();
      return db ? db.getAll("localEvaluation") : structuredClone(memoryEvents);
    },
    async clear() {
      const db = await database();
      if (db) await db.clear("localEvaluation");
      else memoryEvents.length = 0;
    },
  };

  async function clearHistory() {
    const db = await database();
    if (db) {
      const tx = db.transaction(
        ["selectedResponses", "ngramModel"],
        "readwrite",
      );
      await Promise.all([
        tx.objectStore("selectedResponses").clear(),
        tx.objectStore("ngramModel").clear(),
        tx.done,
      ]);
    } else {
      memorySelections.clear();
      memoryModel = null;
    }
  }

  async function clearAll() {
    const db = await database();
    const defaults = structuredClone(DEFAULT_PREFERENCES);
    if (db) {
      const tx = db.transaction([...db.objectStoreNames], "readwrite");
      await Promise.all([
        tx.objectStore("localPreferences").put(defaults, SINGLETON_KEY),
        tx.objectStore("selectedResponses").clear(),
        tx.objectStore("ngramModel").clear(),
        tx.objectStore("localEvaluation").clear(),
        tx.objectStore("phrasePictures").clear(),
        tx.done,
      ]);
    } else {
      memoryPrefs = defaults;
      memorySelections.clear();
      memoryModel = null;
      memoryEvents.length = 0;
      memoryPictures.clear();
    }
    pictureChanges.emit();
    changes.emit(structuredClone(defaults));
  }

  return {
    phrasePictures,
    preferences,
    selectedResponses,
    evaluation,
    ngramModel,
    clearHistory,
    clearAll,
    isMemoryOnly: async () => (await database()) === null,
  };
}

export type LocalStore = ReturnType<typeof createLocalStorage>;

// Default buses own their subscription. A provider may also receive an external bus.
const defaultSubscriptions = new WeakMap<EventBus, EvaluationRepo>();

export function subscribeEvaluation(
  events: EventBus,
  evaluation: EvaluationRepo,
) {
  if (defaultSubscriptions.get(events) === evaluation) return;
  return events.subscribe((event) => {
    void evaluation
      .append(event)
      .catch(() => console.warn("Could not save a local evaluation event."));
  });
}

export function createStorageServices(store: LocalStore, evaluation = store.evaluation) {
  const events = new SimpleEventBus();
  subscribeEvaluation(events, evaluation);
  defaultSubscriptions.set(events, evaluation);
  return {
    events,
    evaluation,
    preferences: store.preferences,
    selectedResponses: store.selectedResponses,
  };
}
