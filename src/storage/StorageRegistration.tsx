import { useEffect, useState } from "react";
import type { Services } from "../contracts/services";
import { subscribeEvaluation, type LocalStore } from "./index";

export function StorageRegistration({
  events,
  evaluation,
  store,
  guest,
}: Pick<Services, "events" | "evaluation"> & { store: LocalStore; guest: boolean }) {
  useEffect(
    () => subscribeEvaluation(events, evaluation),
    [events, evaluation],
  );
  const [memoryOnly, setMemoryOnly] = useState(false);
  useEffect(() => {
    if (guest) return;
    let mounted = true;
    void store.isMemoryOnly().then((value) => {
      if (mounted) setMemoryOnly(value);
    });
    return () => {
      mounted = false;
    };
  }, [store, guest]);
  return memoryOnly ? (
    <p role="status">
      Device storage is unavailable. Preferences and history will be lost when
      this page reloads.
    </p>
  ) : null;
}
