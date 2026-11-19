import type {
  AbbreviationContext,
  ConversationState,
  Phrase,
  SelectedResponse,
} from "../../../../contracts";
import {
  normalize,
  relevantForPrompt,
} from "../../../../communication/predict";

export function abbreviationContext(
  { recent, lastQuestion }: ConversationState,
  phrases: Phrase[],
  history: SelectedResponse[],
): AbbreviationContext {
  // The conversation store keeps the latest question at the end of recent.
  const recentUtterances = recent.slice(-3).map(({ text }) => text);
  if (lastQuestion && recentUtterances.at(-1) !== lastQuestion.text) {
    recentUtterances.push(lastQuestion.text);
    if (recentUtterances.length > 3) recentUtterances.shift();
  }
  const topic = recentUtterances.join(" ");
  const prior = relevantForPrompt(topic, history, 3);
  const examples = relevantForPrompt(topic, [...phrases, ...prior], Infinity);
  const unique = new Map<string, string>();
  for (const { text } of examples) {
    const key = normalize(text);
    if (!unique.has(key)) unique.set(key, text);
    if (unique.size === 5) break;
  }
  return { language: "en", recentUtterances, phrases: [...unique.values()] };
}
