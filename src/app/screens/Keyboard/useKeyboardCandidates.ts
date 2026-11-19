import { useEffect, useMemo, useState } from "react";
import type { SelectedResponse } from "../../../contracts";
import {
  buildKeyboardIndex,
  localCandidates,
} from "../../../communication/keyboard/predictions";
import { usePhrases } from "../../../firebase/hooks";
import { useServices } from "../../services/ServicesProvider";

const emptyHistory: SelectedResponse[] = [];

/** T15's hook point for merging AI abbreviation candidates with these local results. */
export function useKeyboardCandidates(
  text: string,
  historyEnabled: boolean,
  historyRevision: number,
) {
  const { selectedResponses } = useServices();
  const { phrases } = usePhrases();
  const [history, setHistory] = useState(emptyHistory);
  useEffect(() => {
    let current = true;
    if (historyEnabled) {
      void selectedResponses.topRelevant("", Infinity).then(
        (items) => {
          if (current) setHistory(items);
        },
        () => {
          if (current) setHistory(emptyHistory);
        },
      );
    }
    return () => {
      current = false;
    };
  }, [selectedResponses, historyEnabled, historyRevision]);

  const index = useMemo(
    () => buildKeyboardIndex(phrases, historyEnabled ? history : emptyHistory),
    [phrases, history, historyEnabled],
  );
  return useMemo(() => localCandidates(text, index), [text, index]);
}
