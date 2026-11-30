import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import type { InputMethod } from "../../contracts";
import { useSelection } from "../../accessibility/components/useSelection";
import { useServices } from "../services/ServicesProvider";
import { ListeningSlot } from "./ListeningSlot";
import { sourceLabels } from "../components/SourceBadge";
import { usePlaybackDisplay } from "./phrasePlayback";
import styles from "./communication.module.css";
import { FrameContext } from "./FrameContext";
import { helpAlertMessage, useHelpAlert } from "./useHelpAlert";

export function AppLayout({
  title,
  board = false,
  composeControl,
  frame = false,
  dashboard = false,
  method,
  children,
}: PropsWithChildren<{
  title: string;
  method: InputMethod | null;
  board?: boolean;
  composeControl?: ReactNode;
  frame?: boolean;
  dashboard?: boolean;
}>) {
  const header = useRef<HTMLElement>(null);
  const {
    selection,
    state: { activeSectionId, focusedTargetId, level },
  } = useSelection();
  useLayoutEffect(() => {
    const cancel = () => selection.cancelDwell();
    window.addEventListener("resize", cancel);
    window.addEventListener("orientationchange", cancel);
    return () => {
      window.removeEventListener("resize", cancel);
      window.removeEventListener("orientationchange", cancel);
    };
  }, [selection]);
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
    const top = board
      ? 8
      : (header.current?.getBoundingClientRect().height ?? 0) + 8;
    if (rect.top < top) window.scrollBy(0, rect.top - top);
    else if (rect.bottom > window.innerHeight)
      window.scrollBy(0, rect.bottom - window.innerHeight + 8);
  }, [activeSectionId, focusedTargetId, level, method, board]);
  const { speech } = useServices();
  const { text, origin, error, historyNotice, helpNotice } = usePlaybackDisplay();
  const help = useHelpAlert();
  const hint = board && !text
    ? method === "gaze"
      ? "Hold your gaze on a phrase to say it aloud."
      : method === "pointer"
        ? "Hold the cursor on a phrase to say it aloud."
        : "Choose a phrase to say it aloud."
    : "";
  // A recent help alert outranks every other notice in this fixed-height row.
  const notice =
    [
      help && helpAlertMessage(help),
      helpNotice,
      error === "Speech synthesis failed: not-allowed"
        ? "The browser blocked audio. Click or tap a phrase to play it."
        : error,
      historyNotice,
    ]
      .filter(Boolean)
      .join(" ") || hint;
  const subscribe = useCallback(
    (notify: () => void) => speech.onSpeakingChange(notify),
    [speech],
  );
  const speaking = useSyncExternalStore(subscribe, () => speech.isSpeaking());
  return (
    <FrameContext.Provider value={frame}>
      <div
        className={styles.shell}
        data-board={board}
        data-gaze={method === "gaze"}
        data-frame={frame}
        data-dashboard={dashboard}
      >
        <header ref={header}>
          <div className={styles.titleRow}>
            <h1>
              {board && (
                <span className={styles.boardMark} aria-hidden="true">
                  “
                </span>
              )}
              {title}
            </h1>
            <ListeningSlot compact={frame} />
          </div>
          <div className={board ? styles.messageRow : undefined}>
            <div
              className={styles.display}
              aria-label="Speaking display"
              role="region"
              data-speaking={speaking}
            >
              <div className={styles.displayHeading}>
                <span>
                  {speaking
                    ? "Speaking"
                    : board && !text
                      ? "Your communication board"
                      : "Your message"}
                </span>
                <span aria-label="Speech source">
                  {text && (origin === "keyboard" ? "Keyboard" : sourceLabels[origin])}
                </span>
              </div>
              <div className={styles.utterance} role="status">
                {text ||
                  (board ? "What would you like to say?" : "Ready to speak")}
              </div>
              <div
                className={styles.notice}
                role="status"
                data-help={help?.status}
              >
                {notice}
              </div>
            </div>
            {composeControl}
          </div>
        </header>
        {children}
      </div>
    </FrameContext.Provider>
  );
}
