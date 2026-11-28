import { useEffect, useState } from "react";
import type { AIResult } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";
import {
  insertWord,
  spokenChoices,
  validNextWords,
} from "../../../communication/keyboard/nextWords";
import type { KeyboardCandidate } from "../../../communication/keyboard/predictions";

export function useReplyWords(question: string, draft: string, policy: string) {
  const { ai } = useServices();
  const [result, setResult] = useState<{
    question: string;
    draft: string;
    policy: string;
    result: AIResult | null;
  }>();
  useEffect(() => {
    if (!question) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let result: AIResult | null = null;
      try {
        result = await ai.predictNextWords(question, draft, controller.signal);
      } catch {
        // A failed request leaves the keyboard and spoken alternatives available.
      }
      if (!controller.signal.aborted)
        setResult({ question, draft, policy, result });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ai, question, draft, policy]);

  const current =
    result?.question === question &&
    result.draft === draft &&
    result.policy === policy
      ? result
      : undefined;
  // Keep the spoken choices in the same tile positions when a slower model answers.
  const choices = spokenChoices(question);
  const written = draft.toLowerCase().split(/\s+/u).slice(0, -1);
  const heard = choices.some((choice) => written.includes(choice.toLowerCase()))
    ? []
    : validNextWords(choices, draft);
  const model = current?.result;
  const words = validNextWords(
    [...heard, ...(model?.suggestions ?? [])],
    draft,
  );
  const candidates: KeyboardCandidate[] = words.map((label) => ({
    label,
    text: insertWord(draft, label),
    detail: heard.includes(label)
      ? "From question"
      : model?.inferenceSource === "ON_DEVICE"
        ? "Device AI"
        : "Cloud AI",
  }));
  return {
    candidates,
    message:
      current && !words.length
        ? "Spell a word to continue."
        : "Choose a word to add it to your reply.",
  };
}
