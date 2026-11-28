import type { LocalPreferences } from "../contracts";
import { createLocalStorage } from "./index";

const KEY = "communication-assistant:guest-access:v1";
const timingLimits = {
  dwellMs: [800, 3000],
  scanIntervalMs: [800, 3000],
  headSelectHoldMs: [300, 2000],
  headNeutralDwellMs: [800, 5000],
} as const;

/** Only non-sensitive access timing survives a guest reload, within this tab.
 * Never restore names, drafts, calibration, selected replies or cloud permission.
 */
function safeTiming(value: unknown): Partial<LocalPreferences> {
  const safe: Partial<LocalPreferences> = {};
  if (!value || typeof value !== "object") return safe;
  for (const [key, [min, max]] of Object.entries(timingLimits)) {
    const timing = key as keyof typeof timingLimits;
    const entry = (value as Record<string, unknown>)[timing];
    if (typeof entry === "number" && Number.isFinite(entry)) {
      safe[timing] = Math.max(min, Math.min(max, entry));
    }
  }
  return safe;
}

export function createGuestStorage(
  storage: Pick<Storage, "getItem" | "setItem"> | undefined = tabStorage(),
) {
  let initial: Partial<LocalPreferences> = {};
  try {
    initial = safeTiming(JSON.parse(storage?.getItem(KEY) ?? "null"));
  } catch {
    /* Fresh safe defaults. */
  }
  const store = createLocalStorage(null, initial);
  const update = store.preferences.update.bind(store.preferences);
  store.preferences.update = async (patch) => {
    const next = await update(patch);
    try {
      storage?.setItem(KEY, JSON.stringify(safeTiming(next)));
    } catch {
      /* Private browsing may disable storage. */
    }
    return next;
  };
  return store;
}

function tabStorage(): Storage | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}
