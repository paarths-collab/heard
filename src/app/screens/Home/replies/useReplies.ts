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
import {
  communicationProfile,
  personalReplies,
  relevantNotes,
  styleLabels,
} from "../../../../communication/predict/personalization";
import type { SelectedResponse } from "../../../../contracts/storage";
import { meaningIndex } from "../../../../communication/predict/semantic";
import { contextMemoryFor } from "../../../../communication/memory/memoryStore";

type Phase =
  | "ready"
  | "generating"
  | "result"
  | "model-unavailable"
  | "network-unavailable"
  | "cloud-unavailable"
  | "permission-required"
  | "timed-out"
  | "error";

const noPhrases: Phrase[] = [];

interface ReplyRequest {
  snapshot: ConversationState;
  mode: LocalPreferences["privacyMode"];
  cloudText: boolean;
  historyEnabled: boolean;
  profileKey: string;
}

interface Generation {
  request: ReplyRequest;
  phase: Phase;
  history: SelectedResponse[];
  generated?: Suggestion[];
}

function failure(error: unknown): Phase {
  if (error instanceof AIError) {
    switch (error.kind) {
      case "model-unavailable":
        return "model-unavailable";
      case "network":
        return "network-unavailable";
      case "cloud-unavailable":
        return "cloud-unavailable";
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
  const services = useServices();
  const { ai, conversation, selectedResponses } = services;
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
  const profile = communicationProfile(prefs?.communicationProfile);
  const profileUsed =
    mode === "private" ||
    (mode === "smartHybrid" && !cloudText) ||
    (cloudText && profile.shareWithCloud);
  const noteCount = relevantNotes(question, profile).length;
  const profileSummary =
    profile.style === "default" && noteCount === 0
      ? ""
      : profileUsed
        ? `${styleLabels[profile.style]} style · ${noteCount} relevant confirmed ${noteCount === 1 ? "note" : "notes"}`
        : "Notes and style kept out of hybrid/cloud prompts.";
  const profileKey = JSON.stringify(profile);
  const request = useMemo(() => {
    if (
      mode &&
      cloudText !== undefined &&
      historyEnabled !== undefined &&
      question.trim() &&
      (snapshot.lastQuestion?.addressed || manual?.snapshot === snapshot)
    ) {
      return { snapshot, mode, cloudText, historyEnabled, profileKey };
    }
    return null;
  }, [snapshot, manual, question, mode, cloudText, historyEnabled, profileKey]);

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
  // The AI service gets every approved phrase and keeps the 5 closest in
  // meaning, so a related phrase with no shared keyword still reaches it.
  const latestApproved = useRef(phrases);
  useLayoutEffect(() => {
    latestApproved.current = phrases;
  }, [phrases]);

  const [generation, setGeneration] = useState<Generation>();
  if (generation && generation.request !== request) setGeneration(undefined);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const current = () =>
      !signal.aborted && conversation.getState() === snapshot;
    async function generate(request: ReplyRequest) {
      let history: SelectedResponse[] = [];
      try {
        deadline = setTimeout(() => {
          if (!current()) return;
          controller.abort();
          setGeneration({ request, phase: "timed-out", history });
        }, 30000);
        const selected = await (request.historyEnabled
          ? selectedResponses.topRelevant(question, 20).catch(() => [])
          : []);
        if (!current()) return;
        // Keyword matches first, then past choices related in meaning, on this device.
        history = await meaningIndex().relevant(question, selected, 3);
        if (!current()) return;
        setGeneration({ request, phase: "generating", history });
        const result = await ai.generateReplies(
          {
            question,
            recentUtterances: request.snapshot.recent
              .slice(-3)
              .map(({ text }) => text),
            phrases: latestApproved.current.map(({ text }) => text),
            selectedHistory: history.map(({ text }) => text),
            language: "en",
            // The compressed summary of everything learned, rebuilt after every use.
            memory: await contextMemoryFor(services)
              .latest()
              .catch(() => undefined),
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
      } finally {
        clearTimeout(deadline);
      }
    }
    void generate(request);
    return () => {
      clearTimeout(deadline);
      controller.abort();
    };
  }, [ai, conversation, selectedResponses, services, question, request, snapshot]);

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
      profileSummary: request ? profileSummary : "",
      suggestions: mergeSuggestions({
        saved: personalReplies(question, saved, current?.history ?? []),
        ai: current?.generated,
      }),
    }),
    [question, request, current, saved, replyToLast, profileSummary],
  );
  return view;
}
