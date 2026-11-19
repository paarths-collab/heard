import { useEffect, useState } from "react";
import type { InputMethod } from "../../contracts";
import { useServices } from "../services/ServicesProvider";

export function useInputMethod() {
  const { preferences } = useServices();
  const [method, setMethod] = useState<InputMethod | null>(null);
  useEffect(() => {
    let useInitial = true;
    const unsubscribe = preferences.subscribe((prefs) => {
      useInitial = false;
      setMethod(prefs.inputMethod);
    });
    void preferences.get().then(
      (prefs) => {
        if (useInitial) setMethod(prefs.inputMethod);
      },
      () => {
        if (useInitial) setMethod("pointer");
      },
    );
    return () => {
      useInitial = false;
      unsubscribe();
    };
  }, [preferences]);
  return method;
}
