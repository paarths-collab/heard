import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ContextMemory } from "../../../contracts/ai";
import { contextMemoryFor } from "../../../communication/memory/memoryStore";
import { isEmptyMemory } from "../../../communication/memory/contextMemory";
import { useServices } from "../../services/ServicesProvider";
import { Panel, usePage } from "./Panel";
import styles from "./settings.module.css";

function time(at: number) {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Shows both memories plainly: the compressed context memory that goes with
 * each question, and the size of the full memory it is built from.
 */
export function Memory() {
  const services = useServices();
  const { prefs } = usePage();
  const [, setParams] = useSearchParams();
  const [memory, setMemory] = useState<ContextMemory | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    const store = contextMemoryFor(services);
    const off = store.onChange((next) => {
      setMemory(next);
      setUnavailable(false);
    });
    void store.latest().catch(() => {
      if (mounted) setUnavailable(true);
    });
    return () => {
      mounted = false;
      off();
    };
  }, [services, attempt]);

  const sharing = prefs.privacyMode !== "private" && prefs.consent.cloudText && prefs.communicationProfile?.shareWithCloud === true;
  const open = (section: string) => setParams({ section }, { replace: true });
  return (
    <Panel
      title="What Heard remembers"
      actions={[
        { label: "Preferences and routines", run: () => open("Personalization") },
        { label: "Chosen reply history", run: () => open("History") },
        ...(unavailable
          ? [{
              label: "Retry memory",
              run: () => {
                setUnavailable(false);
                setAttempt((value) => value + 1);
              },
            }]
          : []),
      ]}
    >
      <p>
        Heard saves chosen replies and confirmed notes on this device as your{" "}
        <strong>full memory</strong>. A short <strong>context memory</strong> helps suggest
        replies.
      </p>
      {unavailable ? (
        <p role="status">Could not read memory. Select Retry memory to try again.</p>
      ) : !memory ? (
        <p role="status">Building memory…</p>
      ) : (
        <>
          <h3>Context memory{isEmptyMemory(memory) ? "" : `, updated ${time(memory.builtAt)}`}</h3>
          {isEmptyMemory(memory) ? (
            <p>Nothing yet. It fills in as you choose replies and confirm notes.</p>
          ) : (
            <ul className={styles.memoryList}>
              {memory.preferences.map((text) => <li key={"p" + text}>Prefers: {text}</li>)}
              {memory.routines.map((text) => <li key={"r" + text}>Routine: {text}</li>)}
              {memory.favourites.map((item) => (
                <li key={"f" + item.text}>Often chooses: “{item.text}” ({item.count} times)</li>
              ))}
              {memory.topics.length > 0 && <li>Topics: {memory.topics.join(", ")}</li>}
            </ul>
          )}
          <h3>Full memory</h3>
          <p>
            {memory.source.chosenReplies} chosen {memory.source.chosenReplies === 1 ? "reply" : "replies"} ·{" "}
            {memory.source.notes} confirmed {memory.source.notes === 1 ? "note" : "notes"}
            {prefs.historyEnabled ? "" : " · reply learning is off"}
          </p>
          <p>
            Device-only reply suggestions can use this memory.{" "}
            {sharing
              ? "Cloud and hybrid AI can use it because cloud text and personalization sharing are on."
              : "Cloud and hybrid AI can use it only if you allow both cloud text and personalization sharing."}
          </p>
        </>
      )}
    </Panel>
  );
}
