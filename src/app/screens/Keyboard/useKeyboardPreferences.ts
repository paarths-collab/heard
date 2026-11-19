import { useEffect, useState } from "react";
import { DEFAULT_PREFERENCES, type LocalPreferences } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";

export function useKeyboardPreferences() {
  const { preferences } = useServices();
  const [prefs, setPrefs] = useState<LocalPreferences>();
  useEffect(() => {
    let initial = true;
    const unsubscribe = preferences.subscribe((next) => {
      initial = false;
      setPrefs(next);
    });
    void preferences.get().then(
      (next) => {
        if (initial) setPrefs(next);
      },
      () => {
        if (initial) setPrefs(DEFAULT_PREFERENCES);
      },
    );
    return () => {
      initial = false;
      unsubscribe();
    };
  }, [preferences]);
  return prefs;
}
