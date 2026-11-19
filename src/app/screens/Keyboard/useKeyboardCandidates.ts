import { useEffect, useMemo, useState } from "react";
import type { SelectedResponse, Suggestion } from "../../../contracts";
import {
  buildKeyboardIndex,
  localCandidates,
  type KeyboardCandidate,
} from "../../../communication/keyboard/predictions";
import {
  matchesInitials,
  mergeSuggestions,
} from "../../../communication/predict";
import { usePhrases } from "../../../firebase/hooks";
import { useServices } from "../../services/ServicesProvider";
import { useAbbreviation } from "./abbreviation/useAbbreviation";

const emptyHistory: SelectedResponse[] = [];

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
  const { eligible, state, predict } = useAbbreviation(
    text,
    phrases,
    historyEnabled ? history : emptyHistory,
  );
  const candidates = useMemo<
    (KeyboardCandidate & { source?: Suggestion })[]
  >(() => {
    if (!eligible) return localCandidates(text, index);
    const saved = index.initials
      .byInitials(text)
      .filter((s) => matchesInitials(s.text, text));
    return mergeSuggestions({ saved, ai: state?.suggestions }, Infinity)
      .filter((s) => matchesInitials(s.text, text, { allowTypo: true }))
      .map((source) => ({ text: source.text, label: source.text, source }));
  }, [eligible, index, state, text]);
  const noMatch =
    state && !state.pending && !candidates.length
      ? "No match. Add another letter or spell a word."
      : "";
  return {
    candidates,
    predict: eligible ? predict : undefined,
    pending: state?.pending,
    waiting: eligible && !state,
    message: [state?.message, noMatch].filter(Boolean).join(" "),
  };
}
