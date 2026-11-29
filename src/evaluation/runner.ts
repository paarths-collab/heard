import { publicEnv } from "../config/env";
import { AIError, type AIService, type LocalPreferences } from "../contracts";
import {
  DEFAULT_CLOUD_MODEL,
  FirebaseAIService,
  type AIServiceDeps,
  type FirebaseAIServiceOptions,
} from "../ai";
import type { Item } from "./fixture";
import type { Route, Row, Run } from "./metrics";

export const modelNames: Record<Route, string> = {
  ONLY_ON_DEVICE: "Chrome’s built-in Gemini Nano",
  ONLY_IN_CLOUD: publicEnv.NEXT_PUBLIC_CLOUD_MODEL || DEFAULT_CLOUD_MODEL,
};

export function cloudAllowed(prefs: LocalPreferences) {
  return prefs.privacyMode !== "private" && prefs.consent.cloudText;
}

// This view is confined to the evaluation gateway. Its reads also cover the
// gateway's final consent check after model setup, and its invalid-output retry.
export function evaluationPreferences(
  route: Route,
  current: LocalPreferences,
): LocalPreferences {
  if (route === "ONLY_IN_CLOUD" && !cloudAllowed(current))
    throw new AIError("consent-required");
  // The fixed test set is scored without the person's notes, reply style or
  // memory, so results are comparable and nothing personal reaches the cloud.
  const { communicationProfile: _personal, ...rest } = current;
  void _personal;
  return {
    ...rest,
    displayName: "Sam",
    historyEnabled: false,
    privacyMode: route === "ONLY_ON_DEVICE" ? "private" : "cloudEnhanced",
  };
}

export function createEvaluationAI(
  route: Route,
  deps: AIServiceDeps,
  session?: FirebaseAIServiceOptions["session"],
) {
  const preferences = {
    ...deps.preferences,
    get: async () => evaluationPreferences(route, await deps.preferences.get()),
  };
  return new FirebaseAIService(() => ({ events: deps.events, preferences }), {
    session,
  });
}

const reasons = {
  "consent-required":
    "Cloud text permission is required. Check privacy settings before retrying.",
  network: "Network unavailable. Check the connection and retry.",
  "cloud-unavailable":
    "The cloud refused the request. Check App Check (debug token or reCAPTCHA key) and AI Logic setup, then retry.",
  "model-unavailable":
    "Model unavailable. Check model readiness and configuration before retrying.",
  unknown: "The request failed. Check model configuration and retry.",
};

export async function runEvaluation(
  route: Route,
  fixture: Item[],
  ai: Pick<AIService, "generateReplies" | "expandAbbreviation">,
  signal: AbortSignal,
  onProgress: (completed: number) => void,
): Promise<Run> {
  const run: Run = {
    route,
    model: modelNames[route],
    startedAt: new Date().toISOString(),
    status: "complete",
    reason: null,
    rows: [],
  };
  const source = route === "ONLY_ON_DEVICE" ? "ON_DEVICE" : "IN_CLOUD";
  for (const item of fixture) {
    const start = performance.now();
    let row: Row;
    try {
      if (signal.aborted) throw new AIError("aborted");
      const result =
        item.kind === "reply"
          ? await ai.generateReplies(
              {
                question: item.question,
                recentUtterances: item.context,
                phrases: [],
                selectedHistory: [],
                language: "en",
              },
              signal,
            )
          : await ai.expandAbbreviation(
              item.abbreviation,
              { recentUtterances: [], phrases: [], language: "en" },
              signal,
            );
      if (signal.aborted) throw new AIError("aborted");
      if (result.inferenceSource !== source) {
        run.status = "interrupted";
        run.reason =
          "The reported inference source differed from the selected route.";
        break;
      }
      row = {
        id: item.id,
        suggestions: result.suggestions.slice(0, 4),
        source,
        latencyMs: result.latencyMs,
        error: null,
        review: null,
      };
    } catch (error) {
      const kind = error instanceof AIError ? error.kind : "unknown";
      if (signal.aborted || kind === "aborted") {
        run.status = "stopped";
        break;
      }
      if (kind !== "invalid-output") {
        run.status = "interrupted";
        run.reason = reasons[kind];
        break;
      }
      // The service exhausted its validation retry. Count this attempt as a miss.
      row = {
        id: item.id,
        suggestions: [],
        source: null,
        latencyMs: performance.now() - start,
        error: kind,
        review: null,
      };
    }
    run.rows.push(row);
    onProgress(run.rows.length);
  }
  return run;
}
