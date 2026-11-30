import { onAuthStateChanged, type Auth } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type CollectionReference,
  type DocumentSnapshot,
  type Firestore,
} from "firebase/firestore";
import {
  PHRASE_CODE_PATTERN,
  type NewPhrase,
  type Phrase,
  type PhraseRepo,
  type PhraseUpdate,
} from "../contracts/phrase";
import { InMemoryPhraseRepo } from "../contracts/fakes/InMemoryPhraseRepo";
import { firebaseError, getFirebase } from "./client";
import { essentialPhrases } from "./seeds";

function readPhrase(snapshot: DocumentSnapshot): Phrase {
  const data = snapshot.data({ serverTimestamps: "estimate" });
  if (!data) throw new Error(`Phrase not found: ${snapshot.id}`);
  return {
    id: snapshot.id,
    ...(data.code == null ? {} : { code: data.code }),
    ...(data.photo ? { photo: data.photo } : {}),
    text: data.text,
    category: data.category,
    pinned: data.pinned,
    displayOrder: data.displayOrder,
    updatedAt: data.updatedAt.toMillis(),
    updatedBy: data.updatedBy,
  };
}

export function phraseFields(input: NewPhrase, uid: string) {
  return {
    ...(input.code == null ? {} : { code: input.code }),
    ...(input.photo ? { photo: input.photo } : {}),
    text: input.text,
    category: input.category,
    pinned: input.pinned,
    displayOrder: input.displayOrder,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
}

export function newPhraseRef(
  phrases: CollectionReference,
  code?: string | null,
) {
  if (code != null && !PHRASE_CODE_PATTERN.test(code)) {
    throw new Error(`Invalid phrase code: ${code}`);
  }
  return doc(phrases, code ?? `p_${doc(phrases).id}`);
}

function documentId(id: string) {
  if (!id || id.includes("/"))
    throw new Error("Expected a single document ID.");
  return id;
}

/** With no explicit profile, follow the signed-in Communicator's own profile. */
export class FirestorePhraseRepo implements PhraseRepo {
  constructor(
    private db: Firestore,
    private auth: Auth,
    private profileId?: string,
  ) {}

  private phrases(uid: string) {
    return collection(
      this.db,
      "profiles",
      documentId(this.profileId ?? uid),
      "phrases",
    );
  }

  private uid() {
    if (!this.auth.currentUser) throw new Error("Sign in to edit phrases.");
    return this.auth.currentUser.uid;
  }

  subscribe(
    listener: (phrases: Phrase[]) => void,
    onError?: (error: Error) => void,
  ) {
    let stop: (() => void) | undefined;
    const defaults = () => new InMemoryPhraseRepo(essentialPhrases).list();
    const stopAuth = onAuthStateChanged(
      this.auth,
      (user) => {
        if ((this.auth.currentUser?.uid ?? null) !== (user?.uid ?? null)) return;
        stop?.();
        stop = undefined;
        if (!user) {
          listener(this.profileId ? [] : defaults());
          return;
        }
        listener([]);
        let receivedProfileList = false;
        let showingDefaults = false;
        const current = () => this.auth.currentUser?.uid === user.uid;
        const showFallback = () => {
          if (this.profileId || receivedProfileList || showingDefaults) return;
          showingDefaults = true;
          listener(defaults());
        };
        stop = onSnapshot(
          query(this.phrases(user.uid), orderBy("displayOrder")),
          { includeMetadataChanges: true },
          (snapshot) => {
            if (!current()) return;
            // An empty offline cache is not an empty profile. Keep the built-in
            // board usable until there is a saved list or a server answer.
            if (
              !this.profileId &&
              !receivedProfileList &&
              snapshot.empty &&
              snapshot.metadata.fromCache
            ) {
              showFallback();
              return;
            }
            if (!receivedProfileList || snapshot.docChanges().length) {
              receivedProfileList = true;
              listener(snapshot.docs.map(readPhrase));
            }
          },
          (error) => {
            if (!current()) return;
            showFallback();
            onError?.(error);
          },
        );
      },
      onError,
    );
    return () => {
      stopAuth();
      stop?.();
    };
  }

  async create(input: NewPhrase): Promise<Phrase> {
    const uid = this.uid();
    const phrases = this.phrases(uid);
    const ref = newPhraseRef(phrases, input.code);
    const fields = phraseFields(input, uid);
    if (input.code === undefined) {
      await setDoc(ref, fields);
    } else {
      await runTransaction(this.db, async (batch) => {
        if ((await batch.get(ref)).exists())
          throw new Error(`Phrase code already used: ${ref.id}`);
        batch.set(ref, fields);
      });
    }
    return readPhrase(await getDoc(ref));
  }

  async update(id: string, patch: PhraseUpdate) {
    const uid = this.uid();
    const fields: Record<string, string | number | boolean | null> = {};
    for (const key of ["text", "category", "pinned", "displayOrder", "photo"] as const) {
      const value = patch[key];
      if (value !== undefined) fields[key] = value;
    }
    await updateDoc(doc(this.phrases(uid), documentId(id)), {
      ...fields,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  }

  async remove(id: string) {
    await deleteDoc(doc(this.phrases(this.uid()), documentId(id)));
  }

  async renameCode(id: string, newCode: string | null): Promise<Phrase> {
    const uid = this.uid();
    const phrases = this.phrases(uid);
    const source = doc(phrases, documentId(id));
    const target = newPhraseRef(phrases, newCode);
    // A transaction commits one write batch and conditions it on BOTH reads.
    // A standalone writeBatch would overwrite a concurrently claimed code.
    const unchanged = await runTransaction(this.db, async (batch) => {
      const old = readPhrase(await batch.get(source));
      if ((old.code ?? null) === newCode) return old;
      if ((await batch.get(target)).exists())
        throw new Error(`Phrase code already used: ${target.id}`);
      const input: NewPhrase = {
        ...(old.photo ? { photo: old.photo } : {}),
        text: old.text,
        category: old.category,
        pinned: old.pinned,
        displayOrder: old.displayOrder,
        ...(newCode === null ? {} : { code: newCode }),
      };
      batch.delete(source);
      batch.set(target, phraseFields(input, uid));
    });
    return unchanged ?? readPhrase(await getDoc(target));
  }

  async reorder(orderedIds: string[]) {
    const uid = this.uid();
    const phrases = this.phrases(uid);
    const batch = writeBatch(this.db);
    orderedIds.forEach((id, displayOrder) => {
      batch.update(doc(phrases, documentId(id)), {
        displayOrder,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    });
    await batch.commit();
  }
}

export function createPhraseRepo(profileId?: string): PhraseRepo {
  if (firebaseError) return new InMemoryPhraseRepo(essentialPhrases);
  const { auth, db } = getFirebase();
  return new FirestorePhraseRepo(db, auth, profileId);
}
