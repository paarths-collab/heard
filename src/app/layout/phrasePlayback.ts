import { useSyncExternalStore } from "react";
import type { Services } from "../../contracts";
import { useServices } from "../services/ServicesProvider";

// Home and Library are sibling routes. Keep their display with the provider's
// playback session so it survives navigation without persisting any phrase text.
function createPlayback({
  speech,
  events,
  preferences,
  selectedResponses,
}: Services) {
  let snapshot = { text: "", lastCompleted: "", error: "", historyNotice: "" };
  let request = 0;
  const listeners = new Set<() => void>();
  function update(patch: Partial<typeof snapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  }
  async function remember(text: string) {
    try {
      if ((await preferences.get()).historyEnabled)
        await selectedResponses.record(text);
    } catch {
      update({ historyNotice: "Could not save phrase usage on this device." });
    }
  }
  async function play(text: string, repeat: boolean) {
    const current = ++request;
    update({ text, error: "", historyNotice: "" });
    try {
      if (repeat) await speech.repeatLast();
      else await speech.speak(text);
      if (current !== request) return;
      if (!repeat) {
        update({ lastCompleted: text });
        events.emit({ type: "phrase-spoken", origin: "saved-phrase" });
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
    select(text: string) {
      void remember(text);
      void play(text, false);
    },
    stop() {
      ++request;
      speech.stop();
    },
    repeat() {
      if (snapshot.lastCompleted) void play(snapshot.lastCompleted, true);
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
