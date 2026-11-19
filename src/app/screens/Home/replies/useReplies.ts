import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AIError,
  type AIResult,
  type ConversationState,
  type Suggestion,
  type Phrase,
  type LocalPreferences,
} from "../../../../contracts";
import {
  mergeSuggestions,
  relevantForPrompt,
} from "../../../../communication/predict";
import { usePhrases } from "../../../../firebase/hooks";
import { useServices } from "../../../services/ServicesProvider";

type Phase =
  | "ready"
  | "generating"
  | "result"
  | "model-unavailable"
  | "network-unavailable"
  | "permission-required"
  | "error";

const noPhrases: Phrase[] = [];

interface ReplyRequest {
  snapshot: ConversationState;
  mode: LocalPreferences["privacyMode"];
  cloudText: boolean;
  historyEnabled: boolean;
}

interface Generation {
  request: ReplyRequest;
  phase: Phase;
  history: Suggestion[];
  generated?: Suggestion[];
}

function failure(error: unknown): Phase {
  if (error instanceof AIError) {
    switch (error.kind) {
      case "model-unavailable":
        return "model-unavailable";
      case "network":
        return "network-unavailable";
      case "consent-required":
        return "permission-required";
    }
  }
  return "error";
}

function generatedSuggestions(result: AIResult): Suggestion[] {
  return result.suggestions.map((text) => ({
    text,
    origin: result.inferenceSource === "ON_DEVICE" ? "device-ai" : "cloud-ai",
    latencyMs: result.latencyMs,
  }));
}

export function useReplies(prefs: LocalPreferences | undefined) {
  const { ai, conversation, selectedResponses } = useServices();
  const subscribe = useCallback(
    (notify: () => void) => conversation.subscribe(notify),
    [conversation],
  );
  const snapshot = useSyncExternalStore(subscribe, () =>
    conversation.getState(),
  );
  const [manual, setManual] = useState<{ snapshot: ConversationState }>();
  if (manual && manual.snapshot !== snapshot) setManual(undefined);
  const question = snapshot.lastQuestion?.text ?? "";
  // An explicit request applies only to the utterance that was on screen.
  const mode = prefs?.privacyMode;
  const cloudText = prefs?.consent.cloudText;
  const historyEnabled = prefs?.historyEnabled;
  const request = useMemo(() => {
    if (
      mode &&
      cloudText !== undefined &&
      historyEnabled !== undefined &&
      question.trim() &&
      (snapshot.lastQuestion?.addressed || manual?.snapshot === snapshot)
    ) {
      return { snapshot, mode, cloudText, historyEnabled };
    }
    return null;
  }, [snapshot, manual, question, mode, cloudText, historyEnabled]);

  const approved = usePhrases();
  const phrases = approved.loading ? noPhrases : approved.phrases;
  const saved = useMemo<Suggestion[]>(
    () =>
      request
        ? relevantForPrompt(question, phrases, 5).map(({ text }) => ({
            text,
            origin: "saved-phrase",
          }))
        : [],
    [request, phrases, question],
  );
  // Caregiver edits update the local tiles without starting another AI request.
  const latestSaved = useRef(saved);
  useLayoutEffect(() => {
    latestSaved.current = saved;
  }, [saved]);

  const [generation, setGeneration] = useState<Generation>();
  if (generation && generation.request !== request) setGeneration(undefined);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    const current = () =>
      !signal.aborted && conversation.getState() === snapshot;
    async function generate(request: ReplyRequest) {
      let history: Suggestion[] = [];
      try {
        const selected = await (request.historyEnabled
          ? selectedResponses.topRelevant(question, 3).catch(() => [])
          : []);
        if (!current()) return;
        history = relevantForPrompt(question, selected, 3).map(({ text }) => ({
          text,
          origin: "history",
        }));
        setGeneration({ request, phase: "generating", history });
        const result = await ai.generateReplies(
          {
            question,
            recentUtterances: request.snapshot.recent
              .slice(-3)
              .map(({ text }) => text),
            phrases: latestSaved.current.map(({ text }) => text),
            selectedHistory: history.map(({ text }) => text),
            language: "en",
          },
          signal,
        );
        if (current())
          setGeneration({
            request,
            phase: "result",
            history,
            generated: generatedSuggestions(result),
          });
      } catch (error) {
        if (current())
          setGeneration({ request, phase: failure(error), history });
      }
    }
    void generate(request);
    return () => controller.abort();
  }, [ai, conversation, selectedResponses, question, request, snapshot]);

  const current = generation?.request === request ? generation : undefined;
  const replyToLast = useCallback(() => {
    if (conversation.getState() === snapshot) setManual({ snapshot });
  }, [conversation, snapshot]);
  const view = useMemo(
    () => ({
      question,
      requested: !!request,
      replyToLast,
      phase: current?.phase ?? (request ? "generating" : "ready"),
      suggestions: mergeSuggestions({
        saved: [...saved, ...(current?.history ?? [])],
        ai: current?.generated,
      }),
    }),
    [question, request, current, saved, replyToLast],
  );
  return view;
}
