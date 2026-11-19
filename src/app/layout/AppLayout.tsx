import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PropsWithChildren,
} from "react";
import type { InputMethod } from "../../contracts";
import { useSelection } from "../../accessibility/components/useSelection";
import { useServices } from "../services/ServicesProvider";
import { ListeningSlot } from "./ListeningSlot";
import { usePlaybackDisplay } from "./phrasePlayback";
import styles from "./communication.module.css";

export function AppLayout({
  title,
  method,
  children,
}: PropsWithChildren<{ title: string; method: InputMethod | null }>) {
  const header = useRef<HTMLElement>(null);
  const {
    state: { activeSectionId, focusedTargetId, level },
  } = useSelection();
  // Scan focus is managed by the controller, so native DOM focus won't scroll it into view.
  useLayoutEffect(() => {
    if (!activeSectionId || (method !== "head" && method !== "switch")) return;
    const heading = document.getElementById(activeSectionId);
    const target =
      level === "target" && focusedTargetId
        ? heading?.closest("section")?.querySelector('[data-focused="true"]')
        : heading;
    const rect = target?.getBoundingClientRect();
    if (!rect?.height) return;
    const top = (header.current?.getBoundingClientRect().height ?? 0) + 8;
    if (rect.top < top) window.scrollBy(0, rect.top - top);
    else if (rect.bottom > window.innerHeight)
      window.scrollBy(0, rect.bottom - window.innerHeight + 8);
  }, [activeSectionId, focusedTargetId, level, method]);
  const { speech } = useServices();
  const { text, error, historyNotice } = usePlaybackDisplay();
  const subscribe = useCallback(
    (notify: () => void) => speech.onSpeakingChange(notify),
    [speech],
  );
  const speaking = useSyncExternalStore(subscribe, () => speech.isSpeaking());
  return (
    <div className={styles.shell} data-gaze={method === "gaze"}>
      <header ref={header}>
        <div className={styles.titleRow}>
          <h1>{title}</h1>
          <ListeningSlot />
        </div>
        <div
          className={styles.display}
          aria-label="Speaking display"
          role="region"
          data-speaking={speaking}
        >
          <div className={styles.displayHeading}>
            <span>{speaking ? "Speaking" : "Speaking display"}</span>
            <span aria-label="Speech source">{text && "Saved phrase"}</span>
          </div>
          <div className={styles.utterance} role="status">
            {text || "Ready to speak"}
          </div>
          <div className={styles.notice} role="status">
            {[error, historyNotice].filter(Boolean).join(" ")}
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
