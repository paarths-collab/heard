import { useSyncExternalStore } from "react";
import { isHelpPhrase, type Services, type SuggestionOrigin } from "../../contracts";
import { playAttentionTone } from "../../communication/speech/attention";
import { useServices } from "../services/ServicesProvider";

type PlaybackOrigin = SuggestionOrigin | "keyboard";

// Keep the latest completed message across communication routes for this session.
function createPlayback({
  speech,
  events,
  preferences,
  selectedResponses,
  alerts,
}: Services) {
  let snapshot = {
    text: "",
    origin: "saved-phrase" as PlaybackOrigin,
    lastCompleted: "",
    completedOrigin: "saved-phrase" as PlaybackOrigin,
    error: "",
    historyNotice: "",
    helpNotice: "",
  };
  let request = 0;
  let helpRequest = 0;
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
  async function changeHelp(action: "raise" | "resolve") {
    const current = ++helpRequest;
    update({ helpNotice: "" });
    try {
      await alerts[action]();
    } catch (error) {
      if (current !== helpRequest) return;
      if (action === "resolve") {
        update({ helpNotice: "Family may still see your help alert. Choose I'm OK now again." });
        return;
      }
      const signedOut = error instanceof Error && error.message.startsWith("Sign in");
      update({
        helpNotice: signedOut
          ? "Sign in to alert family too."
          : "Help alert did not reach family. Choose help again to retry.",
      });
    }
  }
  async function play(
    text: string,
    origin: PlaybackOrigin,
    repeat: boolean,
    attention = false,
  ) {
    const current = ++request;
    update({ text, origin, error: "", historyNotice: "" });
    try {
      if (attention) await playAttentionTone();
      if (current !== request) return false;
      await speech.speak(text);
      if (current !== request) return false;
      if (!repeat) {
        update({ lastCompleted: text, completedOrigin: origin });
        if (origin !== "keyboard") events.emit({ type: "phrase-spoken", origin });
      }
      return true;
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
      return false;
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
      if (help) void changeHelp("raise");
      void play(text, origin, false, help);
    },
    sayHelpDetail(text: string) {
      void play(text, "saved-phrase", false);
    },
    speakTyped(text: string) {
      return play(text, "keyboard", false);
    },
    /** The person said they are OK: cancel the alert for family and say so. */
    cancelHelp() {
      void changeHelp("resolve");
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
