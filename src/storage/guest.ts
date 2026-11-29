import type { InputMethod, LocalPreferences, PrivacyMode } from "../contracts";
import type { SelectedResponse } from "../contracts/storage";
import { communicationProfile } from "../communication/predict/personalization";
import { createLocalStorage } from "./index";

const KEY = "communication-assistant:guest-session:v2";
const timingLimits = {
  dwellMs: [800, 3000],
  scanIntervalMs: [800, 3000],
  headSelectHoldMs: [300, 2000],
  headNeutralDwellMs: [800, 5000],
} as const;
const privacyModes = new Set<PrivacyMode>(["private", "smartHybrid", "cloudEnhanced"]);
const inputMethods = new Set<InputMethod>(["pointer", "head", "gaze", "switch"]);
const MAX_SELECTIONS = 300;

interface GuestSession {
  preferences: Partial<LocalPreferences>;
  selections: SelectedResponse[];
}

/**
 * What a guest keeps across a reload of the same tab. The browser clears tab
 * storage when the tab closes, so the next person starts fresh. Names, drafts
 * and calibrations are never kept; everything read back is validated.
 */
function safePreferences(value: unknown): Partial<LocalPreferences> {
  const safe: Partial<LocalPreferences> = {};
  if (!value || typeof value !== "object") return safe;
  const source = value as Record<string, unknown>;
  for (const [key, [min, max]] of Object.entries(timingLimits)) {
    const timing = key as keyof typeof timingLimits;
    const entry = source[timing];
    if (typeof entry === "number" && Number.isFinite(entry))
      safe[timing] = Math.max(min, Math.min(max, entry));
  }
  const consent = source.consent as Record<string, unknown> | undefined;
  if (consent && typeof consent.cloudText === "boolean" && typeof consent.cloudAudio === "boolean")
    safe.consent = { cloudText: consent.cloudText, cloudAudio: consent.cloudAudio };
  if (privacyModes.has(source.privacyMode as PrivacyMode))
    safe.privacyMode = source.privacyMode as PrivacyMode;
  // Cloud Enhanced is only valid with cloud-text permission; otherwise stay private.
  if (safe.privacyMode === "cloudEnhanced" && !safe.consent?.cloudText) safe.privacyMode = "private";
  if (safe.privacyMode === "private" && safe.consent) safe.consent = { cloudText: false, cloudAudio: false };
  if (inputMethods.has(source.inputMethod as InputMethod)) safe.inputMethod = source.inputMethod as InputMethod;
  if (source.voiceId === null || (typeof source.voiceId === "string" && source.voiceId.length <= 200))
    safe.voiceId = source.voiceId as string | null;
  if (typeof source.historyEnabled === "boolean") safe.historyEnabled = source.historyEnabled;
  if (source.communicationProfile && typeof source.communicationProfile === "object")
    safe.communicationProfile = communicationProfile(source.communicationProfile as LocalPreferences["communicationProfile"]);
  return safe;
}

function safeSelections(value: unknown): SelectedResponse[] {
  if (!Array.isArray(value)) return [];
  const result: SelectedResponse[] = [];
  for (const entry of value.slice(0, MAX_SELECTIONS)) {
    if (!entry || typeof entry !== "object") continue;
    const { text, count, lastUsedAt, keywords } = entry as Record<string, unknown>;
    if (typeof text !== "string" || !text.trim() || text.length > 200) continue;
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1) continue;
    if (typeof lastUsedAt !== "number" || !Number.isFinite(lastUsedAt)) continue;
    const words = Array.isArray(keywords)
      ? keywords.filter((word): word is string => typeof word === "string" && word.length <= 40).slice(0, 60)
      : [];
    result.push({ text, count: Math.min(count, 100_000), lastUsedAt, ...(words.length ? { keywords: words } : {}) });
  }
  return result;
}

function read(storage: Pick<Storage, "getItem"> | undefined): GuestSession {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? "null") as Record<string, unknown> | null;
    return { preferences: safePreferences(saved?.preferences), selections: safeSelections(saved?.selections) };
  } catch {
    return { preferences: {}, selections: [] };
  }
}

export function createGuestStorage(
  storage: Pick<Storage, "getItem" | "setItem"> | undefined = tabStorage(),
) {
  const initial = read(storage);
  const store = createLocalStorage(null, initial.preferences, initial.selections);
  const save = async () => {
    try {
      const preferences = safePreferences(await store.preferences.get());
      const selections = preferences.historyEnabled === false
        ? []
        : safeSelections(await store.selectedResponses.topRelevant("", MAX_SELECTIONS));
      storage?.setItem(KEY, JSON.stringify({ preferences, selections }));
    } catch {
      /* Private browsing may disable storage; the session still works in memory. */
    }
  };

  const update = store.preferences.update.bind(store.preferences);
  store.preferences.update = async (patch) => {
    const next = await update(patch);
    await save();
    return next;
  };
  const record = store.selectedResponses.record.bind(store.selectedResponses);
  store.selectedResponses.record = async (text, question) => {
    await record(text, question);
    await save();
  };
  // Every way of forgetting also forgets the saved tab copy.
  const forget = <T extends (...args: never[]) => Promise<unknown>>(action: T) =>
    (async (...args: Parameters<T>) => {
      const result = await action(...args);
      await save();
      return result;
    }) as T;
  store.selectedResponses.clear = forget(store.selectedResponses.clear.bind(store.selectedResponses));
  store.clearHistory = forget(store.clearHistory);
  store.clearAll = forget(store.clearAll);
  return store;
}

/**
 * Forget the saved guest session in this tab. Called when someone signs in,
 * so a later signed-out visit on the same device starts fresh.
 */
export function clearGuestSession(storage: Pick<Storage, "removeItem"> | undefined = tabStorage()) {
  try {
    storage?.removeItem(KEY);
  } catch {
    /* Storage blocked: nothing was saved. */
  }
}

function tabStorage(): Storage | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}
