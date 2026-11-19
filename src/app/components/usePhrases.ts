import { useEffect, useState } from "react";
import type { Phrase } from "../../contracts";
import { useServices } from "../services/ServicesProvider";

/** The injected repository supplies sorted snapshots, including cached ones. */
export function usePhrases() {
  const { phrases: repository, selection } = useServices();
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(
    () =>
      repository.subscribe(
        (next) => {
          // A caregiver edit can replace or move the phrase under a dwell.
          if (selection.getState().dwellTargetId) selection.cancelDwell();
          setPhrases(next);
          setError(false);
        },
        () => {
          selection.cancelDwell();
          setError(true);
        },
      ),
    [repository, selection, attempt],
  );
  return { phrases, error, retry: () => setAttempt((n) => n + 1) };
}
