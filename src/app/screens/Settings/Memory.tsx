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
  const [memory, setMemory] = useState<ContextMemory | null>(() => contextMemoryFor(services).current());
  useEffect(() => {
    const store = contextMemoryFor(services);
    const off = store.onChange(setMemory);
    void store.latest().then(setMemory, () => {});
    return off;
  }, [services]);

  const sharing = prefs.privacyMode !== "private" && prefs.consent.cloudText && prefs.communicationProfile?.shareWithCloud === true;
  const open = (section: string) => setParams({ section }, { replace: true });
  return (
    <Panel
      title="What Heard remembers"
      actions={[
        { label: "Preferences and routines", run: () => open("Personalization") },
        { label: "Chosen reply history", run: () => open("History") },
      ]}
    >
      <p>
        Heard keeps two memories, both on this device. The <strong>full memory</strong> holds every reply
        you chose and every note you confirmed. After each use it is compressed into a short{" "}
        <strong>context memory</strong> that goes with every question, so on-device and cloud AI see the
        same picture. For specific details, Heard also looks up the most relevant items by meaning.
      </p>
      {!memory ? (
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
            Sent to on-device AI with each question.{" "}
            {sharing
              ? "Also sent to cloud AI, because you allowed personalization sharing."
              : "Not sent to cloud AI unless you allow personalization sharing."}{" "}
            Never stored in the cloud.
          </p>
        </>
      )}
    </Panel>
  );
}
