import type {
  LocalModelStatus,
  PrivacyMode,
  SuggestionOrigin,
} from "../../../../contracts";

/**
 * One line telling the person where their replies come from. After a result
 * it reports the route the SDK actually used, never the one that was planned.
 */
export function routeStatus({
  mode,
  cloudText,
  model,
  origins,
  questionViaCloud = false,
}: {
  mode: PrivacyMode;
  cloudText: boolean;
  model: LocalModelStatus;
  /** Origins of the replies now shown; empty before any result. */
  origins: readonly SuggestionOrigin[];
  /** The question was transcribed by Cloud audio, so it already left the device. */
  questionViaCloud?: boolean;
}): string {
  const cloud = cloudText && mode !== "private";
  if (origins.includes("cloud-ai")) {
    if (mode === "cloudEnhanced") return "Replies from Cloud AI · Cloud Enhanced mode.";
    return model === "available"
      ? "Replies from Cloud AI this time · on-device AI did not answer."
      : "Replies from Cloud AI · on-device AI isn't ready in this browser.";
  }
  if (origins.includes("device-ai"))
    return questionViaCloud
      ? "Replies made on this device · the question was heard with Cloud audio."
      : "Replies made on this device · the question did not leave it.";
  if (mode === "cloudEnhanced" && cloud) return "Cloud Enhanced · replies use Cloud AI.";
  if (model === "available")
    return cloud
      ? "Smart Hybrid · this device first, Cloud AI if needed."
      : "AI ready · on this device only.";
  return cloud
    ? "Smart Hybrid · Cloud AI until on-device AI is ready."
    : "Set up AI to prepare reply suggestions.";
}
