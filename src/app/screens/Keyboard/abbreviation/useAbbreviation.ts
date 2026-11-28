import { useLayoutEffect, useRef, useState } from "react";
import {
  AIError,
  type Phrase,
  type SelectedResponse,
  type Suggestion,
} from "../../../../contracts";
import { useServices } from "../../../services/ServicesProvider";
import { abbreviationContext } from "./context";

type RequestState = {
  text: string;
  pending: boolean;
  suggestions: Suggestion[];
  message: string;
};

function failureMessage(error: unknown) {
  if (error instanceof AIError) {
    switch (error.kind) {
      case "invalid-output":
        return "";
      case "consent-required":
        return "Cloud text permission required.";
      case "model-unavailable":
        return "On-device AI is unavailable.";
      case "network":
        return "Network unavailable.";
    }
  }
  return "Prediction failed. Try again.";
}

export function useAbbreviation(
  text: string,
  phrases: Phrase[],
  history: SelectedResponse[],
) {
  const { ai, conversation } = useServices();
  const eligible = /^[a-z]{2,}$/i.test(text);
  const [state, setState] = useState<RequestState | null>(null);
  if (state && state.text !== text) setState(null);

  const inputs = useRef({ phrases, history });
  useLayoutEffect(() => {
    inputs.current = { phrases, history };
  }, [phrases, history]);
  const run = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    if (!eligible) return;
    const controller = new AbortController();
    const { signal } = controller;
    let pending = false;
    async function predict() {
      if (pending || signal.aborted) return;
      clearTimeout(timer);
      pending = true;
      setState({ text, pending, suggestions: [], message: "Predicting…" });
      try {
        const ctx = abbreviationContext(
          conversation.getState(),
          inputs.current.phrases,
          inputs.current.history,
        );
        const result = await ai.expandAbbreviation(text, ctx, signal);
        if (signal.aborted) return;
        const suggestions: Suggestion[] = result.suggestions.map(
          (sentence) => ({
            text: sentence,
            origin:
              result.inferenceSource === "ON_DEVICE" ? "device-ai" : "cloud-ai",
            latencyMs: result.latencyMs,
          }),
        );
        setState({ text, pending: false, suggestions, message: "" });
      } catch (error) {
        if (!signal.aborted)
          setState({
            text,
            pending: false,
            suggestions: [],
            message: failureMessage(error),
          });
      } finally {
        pending = false;
      }
    }
    const timer = setTimeout(predict, 800);
    run.current = predict;
    return () => {
      clearTimeout(timer);
      controller.abort();
      run.current = undefined;
    };
  }, [text, eligible, ai, conversation]);

  return { eligible, state, predict: () => run.current?.() };
}
