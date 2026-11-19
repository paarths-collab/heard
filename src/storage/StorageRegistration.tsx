import { useEffect, useState } from "react";
import type { Services } from "../contracts/services";
import { localStore, subscribeEvaluation } from "./index";

export function StorageRegistration({
  events,
  evaluation,
}: Pick<Services, "events" | "evaluation">) {
  useEffect(
    () => subscribeEvaluation(events, evaluation),
    [events, evaluation],
  );
  const [memoryOnly, setMemoryOnly] = useState(false);
  useEffect(() => {
    let mounted = true;
    void localStore.isMemoryOnly().then((value) => {
      if (mounted) setMemoryOnly(value);
    });
    return () => {
      mounted = false;
    };
  }, []);
  return memoryOnly ? (
    <p role="status">
      Device storage is unavailable. Preferences and history will be lost when
      this page reloads.
    </p>
  ) : null;
}
