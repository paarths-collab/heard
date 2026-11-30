import { useLayoutEffect, useRef, useState } from "react";
import {
  AIError,
  type Phrase,
  type Suggestion,
} from "../../../../contracts";
import { useServices } from "../../../services/ServicesProvider";
import { abbreviationContext } from "./context";

const PREDICTION_DEADLINE_MS = 30_000;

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

export function useAbbreviation(text: string, phrases: Phrase[]) {
  const { ai, conversation } = useServices();
  const eligible = /^[a-z]{2,}$/i.test(text);
  const [state, setState] = useState<RequestState | null>(null);
  if (state && state.text !== text) setState(null);

  const approvedPhrases = useRef(phrases);
  useLayoutEffect(() => {
    approvedPhrases.current = phrases;
  }, [phrases]);
  const run = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    if (!eligible) return;
    let active: { controller: AbortController; deadline: ReturnType<typeof setTimeout> } | undefined;
    async function predict() {
      if (active) return;
      clearTimeout(timer);
      const controller = new AbortController();
      const { signal } = controller;
      const deadline = setTimeout(() => {
        controller.abort();
        active = undefined;
        setState({
          text,
          pending: false,
          suggestions: [],
          message: "Prediction took too long. Select Predict to try again.",
        });
      }, PREDICTION_DEADLINE_MS);
      active = { controller, deadline };
      setState({ text, pending: true, suggestions: [], message: "Predicting…" });
      try {
        const ctx = abbreviationContext(
          conversation.getState(),
          approvedPhrases.current,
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
        clearTimeout(deadline);
        if (active?.controller === controller) active = undefined;
      }
    }
    const timer = setTimeout(predict, 800);
    run.current = predict;
    return () => {
      clearTimeout(timer);
      clearTimeout(active?.deadline);
      active?.controller.abort();
      run.current = undefined;
    };
  }, [text, eligible, ai, conversation]);

  return { eligible, state, predict: () => run.current?.() };
}
