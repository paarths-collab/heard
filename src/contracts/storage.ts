import type { Consent, PrivacyMode } from "./ai";
import type { Listener, Unsubscribe } from "./common";
import type { AppEvent } from "./events";
import type { InputMethod } from "./selection";

/** Head-control selection gesture (amendment A3). */
export type HeadSelectGesture =
  "mouthOpen" | "browRaise" | "longBlink" | "neutralDwell";

/** Explicitly chosen by the communicator, never inferred from unselected text. */
export interface CommunicationProfile {
  style: "default" | "brief" | "warm";
  notes: {
    id: string;
    kind: "preference" | "routine";
    /** Words describing when this note is relevant. */
    cues: string;
    text: string;
  }[];
  /** Separate opt-in, effective only alongside cloud-text consent. */
  shareWithCloud: boolean;
}

/**
 * Private on-device preferences (spec §11 `localPreferences`). Stored in
 * IndexedDB only.
 */
export interface LocalPreferences {
  /** AI mode. Default `"private"`. */
  privacyMode: PrivacyMode;
  /** Cloud consents. Default both false. */
  consent: Consent;
  /** Selected speech voice ID, or `null` for the browser default. */
  voiceId: string | null;
  /** Active input method. Default `"pointer"`. */
  inputMethod: InputMethod;
  /** Pointer and gaze dwell time, 800–3000 ms. Default 1500. */
  dwellMs: number;
  /** Switch scanning interval, 800–3000 ms. Default 1500. */
  scanIntervalMs: number;
  /** Head selection gesture. Default `"mouthOpen"`. */
  headSelectGesture: HeadSelectGesture;
  /** Hold time for the head selection gesture, 300–2000 ms. Default 600. */
  headSelectHoldMs: number;
  /** Neutral-position dwell for `"neutralDwell"`. Default 2500. */
  headNeutralDwellMs: number;
  /**
   * Per input method: use keyboard sub-panels of at most four targets
   * (amendment A2). Default true for gaze and switch, false otherwise.
   */
  fourTargetLayout: Record<InputMethod, boolean>;
  /** Opaque head calibration values owned by the head adapter, or `null`. */
  headCalibration: Record<string, number> | null;
  /** Let WebGazer keep calibration data across sessions (A7). Default false. */
  gazeSaveAcrossSessions: boolean;
  /** Maximum listening session, 1–30 minutes. Default 2 (A11). */
  listeningSessionMinutes: number;
  /** Learn from selected replies. Default true. */
  historyEnabled: boolean;
  /** Optional for existing installations. Local, account-specific and editable. */
  communicationProfile?: CommunicationProfile;
  /** Communicator's name, used to detect addressed questions. */
  displayName: string;
  /** Alternate names and recogniser spellings. */
  nameAliases: string[];
  /** Firestore profile ID once set up, otherwise `null`. */
  profileId: string | null;
}

/** Defaults for a fresh install. */
export const DEFAULT_PREFERENCES: Readonly<LocalPreferences> = Object.freeze({
  privacyMode: "private",
  consent: Object.freeze({ cloudText: false, cloudAudio: false }),
  voiceId: null,
  inputMethod: "pointer",
  dwellMs: 1500,
  scanIntervalMs: 1500,
  headSelectGesture: "mouthOpen",
  headSelectHoldMs: 600,
  headNeutralDwellMs: 2500,
  fourTargetLayout: Object.freeze({
    pointer: false,
    head: false,
    gaze: true,
    switch: true,
  }),
  headCalibration: null,
  gazeSaveAcrossSessions: false,
  listeningSessionMinutes: 2,
  historyEnabled: true,
  displayName: "",
  nameAliases: Object.freeze([]) as unknown as string[],
  profileId: null,
});

/** Reads and writes {@link LocalPreferences}. */
export interface PreferencesRepo {
  /** Current preferences, filled with defaults for missing fields. */
  get(): Promise<LocalPreferences>;
  /** Merge `patch` (shallow) and persist. Resolves with the new preferences. */
  update(patch: Partial<LocalPreferences>): Promise<LocalPreferences>;
  /** Receive preferences after every change. */
  subscribe(listener: Listener<LocalPreferences>): Unsubscribe;
}

/** A reply the Communicator actually selected (spec §8 Memory). */
export interface SelectedResponse {
  /** Reply text. */
  text: string;
  /** Times selected. */
  count: number;
  /** Last selection time, milliseconds since the Unix epoch. */
  lastUsedAt: number;
  /** Optional context keywords taken from the question. */
  keywords?: string[];
}

/** Private history of selected replies. Never fed from merely displayed suggestions. */
export interface SelectedResponsesRepo {
  /** Record that `text` was selected, optionally in answer to `question`. */
  record(text: string, question?: string): Promise<void>;
  /** Up to `n` previous selections most relevant to `question`. */
  topRelevant(question: string, n: number): Promise<SelectedResponse[]>;
  /** Delete all selection history. */
  clear(): Promise<void>;
}

/** An {@link AppEvent} as stored, with its time. */
export type EvaluationRecord = AppEvent & {
  /** Time recorded, milliseconds since the Unix epoch. */
  at: number;
};

/** Local, append-only store of metrics events (spec §11 `localEvaluation`). */
export interface EvaluationRepo {
  /** Store one event. */
  append(event: AppEvent): Promise<void>;
  /** All stored records, oldest first. */
  list(): Promise<EvaluationRecord[]>;
  /** Delete all records. */
  clear(): Promise<void>;
}
