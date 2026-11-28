import type { Listener, Unsubscribe } from "./common";

/** Group a saved phrase belongs to. `essentials` are shown on Home. */
export type PhraseCategory = "essentials" | "daily" | "social" | "custom";

/**
 * An approved phrase the Communicator can speak without any AI request
 * (spec §6). Synchronised through Firestore at
 * `profiles/{profileId}/phrases/{id}`.
 */
export interface Phrase {
  /**
   * Document ID. Equals `code` when the phrase has a code (for example
   * `"q1"`), otherwise starts with `p_` (amendment A8).
   */
  id: string;
  /** Optional shortcut code typed on the keyboard; matches {@link PHRASE_CODE_PATTERN}. */
  code?: string;
  /** Exact text shown and spoken. */
  text: string;
  /** Small JPEG chosen by the paired caregiver for this phrase. */
  photo?: string | null;
  /** Group the phrase is listed under. */
  category: PhraseCategory;
  /** Pinned phrases appear in the Home "Essentials" section. */
  pinned: boolean;
  /** Ascending sort position within the phrase list. */
  displayOrder: number;
  /** Last change time in milliseconds since the Unix epoch. */
  updatedAt: number;
  /** Firebase Auth UID of whoever last changed the phrase, when known. */
  updatedBy?: string;
}

/** Valid shortcut codes: `q` followed by one or two digits (amendment A8). */
export const PHRASE_CODE_PATTERN = /^q[0-9]{1,2}$/;

/** Fields supplied when creating a phrase; the repository assigns the rest. */
export type NewPhrase = Omit<Phrase, "id" | "updatedAt" | "updatedBy">;

/** Fields that `PhraseRepo.update` may change. Use `renameCode` for codes. */
export type PhraseUpdate = Partial<
  Pick<Phrase, "text" | "category" | "pinned" | "displayOrder" | "photo">
>;

/** Reads and writes the profile's approved phrases. */
export interface PhraseRepo {
  /**
   * Receive the full phrase list, sorted by `displayOrder`, now and after
   * every change. Works from the offline cache when there is no network.
   */
  subscribe(
    listener: Listener<Phrase[]>,
    onError?: (error: Error) => void,
  ): Unsubscribe;
  /**
   * Create a phrase. Rejects if `code` is invalid or already used.
   * Resolves with the stored phrase, including its assigned `id`.
   */
  create(input: NewPhrase): Promise<Phrase>;
  /** Change text, category, pin state or order of an existing phrase. */
  update(id: string, patch: PhraseUpdate): Promise<void>;
  /** Delete a phrase. */
  remove(id: string): Promise<void>;
  /**
   * Change or clear (`null`) a phrase's code. Because codes are document IDs
   * this deletes the old record and creates a new one in one batch, so the
   * resolved phrase has a new `id`. Rejects on an invalid or taken code.
   */
  renameCode(id: string, newCode: string | null): Promise<Phrase>;
  /** Set `displayOrder` to match the position of each ID in `orderedIds`. */
  reorder(orderedIds: string[]): Promise<void>;
}
