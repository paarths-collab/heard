import { useEffect } from "react";
import {
  DEFAULT_PREFERENCES,
  type InputAdapter,
  type LocalPreferences,
  type Services,
} from "../../contracts";
import { configureInputTiming, inputAdaptersFor } from "../registry";

/** Bind the chosen adapter to the lifetime of this service provider. */
export function useSelectionInput({ selection, preferences }: Services) {
  useEffect(() => {
    let current: InputAdapter | undefined;
    let duration: number | undefined;
    let receivedUpdate = false;
    let mounted = true;

    function apply(prefs: LocalPreferences) {
      const next = inputAdaptersFor(preferences).find(
        (adapter) => adapter.method === prefs.inputMethod,
      );
      const nextDuration =
        prefs.inputMethod === "switch" ? prefs.scanIntervalMs : prefs.dwellMs;
      if (next === current && duration === nextDuration) return;
      current?.stop();
      current = next;
      duration = nextDuration;
      configureInputTiming(prefs.dwellMs, prefs.scanIntervalMs);
      void current
        ?.start(selection)
        .catch((error) =>
          console.error("Input adapter failed to start", error),
        );
    }

    const unsubscribe = preferences.subscribe((prefs) => {
      receivedUpdate = true;
      apply(prefs);
    });
    function applyInitial(prefs: LocalPreferences) {
      if (mounted && !receivedUpdate) apply(prefs);
    }
    void preferences
      .get()
      .then(applyInitial, () => applyInitial(DEFAULT_PREFERENCES));
    return () => {
      mounted = false;
      unsubscribe();
      current?.stop();
    };
  }, [selection, preferences]);
}
