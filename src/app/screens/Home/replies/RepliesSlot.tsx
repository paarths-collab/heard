import { useEffect, useLayoutEffect, useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import {
  SelectableTile,
  useSection,
} from "../../../../accessibility/components";
import { useSelection } from "../../../../accessibility/components/useSelection";
import type { InputMethod, Suggestion } from "../../../../contracts";
import { CloudConsentDialog } from "../../../components/CloudConsentDialog";
import { SourceBadge, sourceLabels } from "../../../components/SourceBadge";
import { StatePanel } from "../../../components/StatePanel";
import type { Choice } from "../../../components/TileSection";
import styles from "../../../layout/communication.module.css";
import { useServices } from "../../../services/ServicesProvider";
import { useKeyboardPreferences } from "../../Keyboard/useKeyboardPreferences";
import { useReplies } from "./useReplies";

const sectionId = "replies";

export function RepliesSlot({
  method,
  back,
}: {
  method: InputMethod | null;
  back?: Choice;
}) {
  const { ai, speech, preferences, selectedResponses, events } = useServices();
  const prefs = useKeyboardPreferences();
  const view = useReplies(prefs);
  const [model, setModel] = useState(ai.status);
  useEffect(() => ai.onStatusChange(setModel), [ai]);
  const cloudEnabled =
    prefs?.privacyMode !== "private" && !!prefs?.consent.cloudText;
  const offerCloud =
    !cloudEnabled &&
    (view.phase === "permission-required" ||
      view.phase === "model-unavailable" ||
      model === "unavailable");

  const { selection, state } = useSelection();
  const { focused, backFocused } = useSection({
    id: sectionId,
    label: "Replies",
  });
  const compact = method === "gaze";
  useLayoutEffect(() => {
    if (compact) selection.enterSection(sectionId);
  }, [compact, selection]);

  useLayoutEffect(() => {
    if (
      !view.question &&
      selection.getState().dwellTargetId?.startsWith("replies/suggestion-")
    ) {
      selection.cancelDwell();
    }
  }, [view.question, selection]);

  // A result or readiness change can move tiles anywhere below this row on Home.
  // Freeze both the choices and their question until the controller releases the dwell.
  const [display, setDisplay] = useState({ view, offerCloud });
  const dwelling = state.dwellTargetId !== null;
  if (
    !dwelling &&
    (display.view !== view || display.offerCloud !== offerCloud)
  ) {
    setDisplay({ view, offerCloud });
  }
  const shown = display.view;
  const { replyToLast } = shown;

  const [dialog, setDialog] = useState(false);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const navigate = useNavigate();

  function speak(reply: Suggestion) {
    setNotice("");
    void speech.speak(reply.text).then(
      () => events.emit({ type: "phrase-spoken", origin: reply.origin }),
      (error: unknown) => {
        if (!(error instanceof Error && error.name === "AbortError")) {
          setNotice("Could not speak this reply.");
        }
      },
    );
    void preferences
      .get()
      .then(async ({ historyEnabled }) => {
        if (historyEnabled)
          await selectedResponses.record(reply.text, shown.question);
      })
      .catch(() => setNotice("Could not save this selection on this device."));
  }

  function action(id: string, label: string, onActivate: () => void) {
    return (
      <SelectableTile
        key={id}
        id={sectionId + "/" + id}
        sectionId={sectionId}
        label={label}
        onActivate={onActivate}
      />
    );
  }

  const tiles: ReactElement[] = [];
  if (display.offerCloud) {
    tiles.push(
      action("allow-cloud", "Allow Cloud AI Predictions", () =>
        setDialog(true),
      ),
    );
  }
  if (shown.question && !shown.requested) {
    tiles.push(action("last-question", "Reply to last question", replyToLast));
  }
  shown.suggestions.forEach((reply, index) => {
    tiles.push(
      <SelectableTile
        key={"reply-" + reply.text}
        id={sectionId + "/suggestion-" + index}
        sectionId={sectionId}
        label={reply.text + " " + sourceLabels[reply.origin]}
        onActivate={() => speak(reply)}
      >
        {reply.text}
        <SourceBadge {...reply} />
      </SelectableTile>,
    );
  });
  if (shown.requested && shown.suggestions.length < 4) {
    tiles.push(action("more", "More options", () => navigate("/phrases")));
  }
  if (shown.phase === "error") {
    tiles.push(
      <StatePanel
        key="error"
        state="error"
        sectionId={sectionId}
        onRetry={replyToLast}
      />,
    );
  } else if (
    shown.phase === "network-unavailable" ||
    (shown.phase === "model-unavailable" && !display.offerCloud)
  ) {
    tiles.push(action("retry", "Retry", replyToLast));
  }

  // Two content cells, a page control and Sections fit the four gaze quadrants.
  const pages =
    compact && tiles.length + Number(!!back) > 4
      ? Math.ceil(tiles.length / 2)
      : 1;
  const currentPage = Math.min(page, pages - 1);
  const visible =
    pages > 1 ? tiles.slice(currentPage * 2, currentPage * 2 + 2) : tiles;
  if (pages > 1)
    visible.push(
      action(
        "page",
        currentPage + 1 === pages ? "First reply page" : "Next reply page",
        () => setPage((currentPage + 1) % pages),
      ),
    );
  if (back) visible.push(action(back.id, back.label, back.onActivate));

  return (
    <section
      className={styles.section}
      aria-labelledby={sectionId}
      data-focused={focused}
    >
      <div className={styles.sectionHeading}>
        <h2 id={sectionId}>Replies</h2>
        {backFocused && method === "switch" && (
          <span className={styles.backFocus}>Back</span>
        )}
      </div>
      {dialog ? (
        <CloudConsentDialog
          sectionId={sectionId}
          compact={compact}
          onClose={() => setDialog(false)}
        />
      ) : (
        <>
          {shown.question && <p>{shown.question}</p>}
          {display.offerCloud && shown.phase !== "permission-required" && (
            <StatePanel state="model-unavailable" />
          )}
          {shown.phase !== "error" &&
            !(display.offerCloud && shown.phase === "model-unavailable") && (
              <StatePanel
                state={shown.phase}
                message={
                  shown.phase === "ready" && !shown.question
                    ? "No question yet"
                    : undefined
                }
              />
            )}
          {notice && <p role="status">{notice}</p>}
          <div className={compact ? styles.quadrants : styles.grid}>
            {visible}
          </div>
          {method === "head" &&
            action("sections", "Back to sections", () =>
              selection.exitSection(),
            )}
        </>
      )}
    </section>
  );
}
