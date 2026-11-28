import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from "idb";
import {
  DEFAULT_PREFERENCES,
  type EvaluationRecord,
  type LocalPreferences,
  type SelectedResponse,
} from "../contracts/storage";

import type { PictureEntry } from "./phrasePictures";

export const DATABASE_NAME = "communication-assistant-local";
export const SINGLETON_KEY = "current";
export const EVENT_LIMIT = 5000;

interface LocalSchema extends DBSchema {
  phrasePictures: { key: string; value: PictureEntry };
  localPreferences: { key: string; value: LocalPreferences };
  selectedResponses: { key: string; value: SelectedResponse };
  ngramModel: { key: string; value: string };
  localEvaluation: { key: number; value: EvaluationRecord };
}

export async function writeStores<
  const Stores extends StoreNames<LocalSchema>[],
  Result,
>(
  db: IDBPDatabase<LocalSchema>,
  stores: Stores,
  write: (
    tx: IDBPTransaction<LocalSchema, Stores, "readwrite">,
  ) => Promise<Result>,
): Promise<Result> {
  const tx = db.transaction(stores, "readwrite");
  const [result] = await Promise.all([write(tx), tx.done]);
  return result;
}

export async function openLocalDatabase(name: string) {
  const db = await openDB<LocalSchema>(name, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore("localPreferences");
        db.createObjectStore("selectedResponses");
        db.createObjectStore("ngramModel");
        db.createObjectStore("localEvaluation", { autoIncrement: true });
      }
      db.createObjectStore("phrasePictures");
    },
    blocking() {
      db.close();
    },
  });

  try {
    // Some private browsing modes allow open but reject the first write.
    await writeStores(db, ["localPreferences"], async (tx) => {
      const current = await tx.store.get(SINGLETON_KEY);
      await tx.store.put(current ?? DEFAULT_PREFERENCES, SINGLETON_KEY);
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
