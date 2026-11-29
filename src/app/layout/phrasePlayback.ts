import { useSyncExternalStore } from "react";
import { isHelpPhrase, type Services, type SuggestionOrigin } from "../../contracts";
import { playAttentionTone } from "../../communication/speech/attention";
import { useServices } from "../services/ServicesProvider";

// Home and Library are sibling routes. Keep their display with the provider's
// playback session so it survives navigation without persisting any phrase text.
function createPlayback({
  speech,
  events,
  preferences,
  selectedResponses,
  alerts,
}: Services) {
  let snapshot = {
    text: "",
    origin: "saved-phrase" as SuggestionOrigin,
    lastCompleted: "",
    completedOrigin: "saved-phrase" as SuggestionOrigin,
    error: "",
    historyNotice: "",
    helpNotice: "",
  };
  let request = 0;
  const listeners = new Set<() => void>();
  function update(patch: Partial<typeof snapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  }
  async function remember(text: string, question?: string) {
    try {
      if ((await preferences.get()).historyEnabled)
        await selectedResponses.record(text, question);
    } catch {
      update({ historyNotice: "Could not save phrase usage on this device." });
    }
  }
  async function raiseHelp() {
    try {
      await alerts.raise();
      update({ helpNotice: "" });
    } catch (error) {
      const signedOut = error instanceof Error && error.message.startsWith("Sign in");
      update({
        helpNotice: signedOut
          ? "Sign in to alert family too."
          : "Help alert did not reach family. Choose help again to retry.",
      });
    }
  }
  async function resolveHelp() {
    try {
      await alerts.resolve();
      update({ helpNotice: "" });
    } catch {
      update({ helpNotice: "Family may still see your help alert. Choose I'm OK now again." });
    }
  }
  async function play(
    text: string,
    origin: SuggestionOrigin,
    repeat: boolean,
    attention = false,
  ) {
    const current = ++request;
    update({ text, origin, error: "", historyNotice: "" });
    try {
      if (attention) await playAttentionTone();
      if (current !== request) return;
      await speech.speak(text);
      if (current !== request) return;
      if (!repeat) {
        update({ lastCompleted: text, completedOrigin: origin });
        events.emit({ type: "phrase-spoken", origin });
      }
    } catch (error) {
      if (
        current === request &&
        !(error instanceof Error && error.name === "AbortError")
      ) {
        update({
          error:
            error instanceof Error ? error.message : "Speech playback failed.",
        });
      }
    }
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => snapshot,
    select(
      text: string,
      origin: SuggestionOrigin = "saved-phrase",
      question?: string,
    ) {
      void remember(text, question);
      // Only a saved help phrase the person selected raises an alert, never an AI suggestion.
      const help = origin === "saved-phrase" && isHelpPhrase(text);
      if (help) void raiseHelp();
      void play(text, origin, false, help);
    },
    /** The person said they are OK: cancel the alert for family and say so. */
    cancelHelp() {
      void resolveHelp();
      this.select("I'm OK now.");
    },
    stop() {
      ++request;
      speech.stop();
    },
    repeat() {
      if (snapshot.lastCompleted)
        void play(snapshot.lastCompleted, snapshot.completedOrigin, true);
    },
  };
}

const sessions = new WeakMap<Services, ReturnType<typeof createPlayback>>();
export function usePhrasePlayback() {
  const services = useServices();
  let playback = sessions.get(services);
  if (!playback) {
    playback = createPlayback(services);
    sessions.set(services, playback);
  }
  return playback;
}

export function usePlaybackDisplay() {
  const playback = usePhrasePlayback();
  return useSyncExternalStore(playback.subscribe, playback.snapshot);
}
