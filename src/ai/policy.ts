import { InferenceMode } from "firebase/ai";
import { AIError, type Consent, type PrivacyMode } from "../contracts/ai";

/** Every kind of model call. Text tasks match `AITask`. */
export type GatedTask = "replies" | "next-word" | "abbreviation" | "transcription" | "fast-path";

/** Routing for abbreviation expansion in Smart Hybrid (T02 gate default: device first). */
export type AbbreviationRouting = "device-first" | "cloud-first";

/**
 * The single consent gate. Returns the Firebase inference mode a call may use
 * or throws `AIError("consent-required")`. Private mode only ever yields
 * `ONLY_ON_DEVICE`, so it can never construct a cloud-capable request.
 */
export function assertAllowed(
  task: GatedTask,
  mode: PrivacyMode,
  consent: Consent,
  abbreviationRouting: AbbreviationRouting = "device-first",
): InferenceMode {
  if (task === "transcription" || task === "fast-path") {
    if (mode === "private") {
      throw new AIError("consent-required", "Private mode never sends audio to the cloud.");
    }
    if (!consent.cloudAudio) {
      throw new AIError("consent-required", "Cloud audio consent is off.");
    }
    if (task === "fast-path" && !consent.cloudText) {
      throw new AIError("consent-required", "The fast path needs cloud text consent too.");
    }
    return InferenceMode.ONLY_IN_CLOUD;
  }
  switch (mode) {
    case "private":
      return InferenceMode.ONLY_ON_DEVICE;
    case "smartHybrid":
      if (!consent.cloudText) return InferenceMode.ONLY_ON_DEVICE;
      return task === "abbreviation" && abbreviationRouting === "cloud-first"
        ? InferenceMode.PREFER_IN_CLOUD
        : InferenceMode.PREFER_ON_DEVICE;
    case "cloudEnhanced":
      if (!consent.cloudText) {
        throw new AIError("consent-required", "Cloud Enhanced needs cloud text consent.");
      }
      return InferenceMode.ONLY_IN_CLOUD;
  }
}
