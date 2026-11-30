import { useEffect, useLayoutEffect, useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import {
  SelectableTile,
  useSection,
} from "../../../../accessibility/components";
import { useSelection } from "../../../../accessibility/components/useSelection";
import type { InputMethod } from "../../../../contracts";
import { CloudConsentDialog } from "../../../components/CloudConsentDialog";
import { SourceBadge, sourceLabels } from "../../../components/SourceBadge";
import { StatePanel } from "../../../components/StatePanel";
import type { Choice } from "../../../components/TileSection";
import styles from "../../../layout/communication.module.css";
import { usePhrasePlayback } from "../../../layout/phrasePlayback";
import { useServices } from "../../../services/ServicesProvider";
import { useKeyboardPreferences } from "../../Keyboard/useKeyboardPreferences";
import { useReplies } from "./useReplies";
import { PagedText } from "../../../components/PagedText";
import { QuestionEditor } from "./QuestionEditor";
import { routeStatus } from "./routeStatus";
import { listeningSessionFor } from "../../../../listening";
import { useFrame } from "../../../layout/FrameContext";

const sectionId = "replies";

const quickAnswers = [
  { id: "quick-yes", text: "Yes.", answer: true },
  { id: "quick-no", text: "No.", answer: true },
  { id: "quick-wait", text: "One moment, please.", answer: false },
  { id: "quick-repeat", text: "Please say that again.", answer: false },
];

export function RepliesSlot({
  method,
  back,
  demo = false,
}: {
  method: InputMethod | null;
  back?: Choice;
  demo?: boolean;
}) {
  const services = useServices();
  const { ai } = services;
  const playback = usePhrasePlayback();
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
  const frame = useFrame();
  const compact = method === "gaze" || frame;
  useLayoutEffect(() => {
    if (compact) selection.enterSection(sectionId);
  }, [compact, selection, method]);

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
  const { replyToLast: requestReplies } = shown;

  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reading, setReading] = useState(false);
  const [questionDraft, setQuestionDraft] = useState("");
  const [page, setPage] = useState(0);
  const [pagedQuestion, setPagedQuestion] = useState(shown.question);
  if (pagedQuestion !== shown.question && !dwelling) {
    setPagedQuestion(shown.question);
    setPage(0);
  }
  const replyToLast = () => {
    setPage(0);
    requestReplies();
  };
  const navigate = useNavigate();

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
  if (shown.question && !shown.requested) {
    tiles.push(action("last-question", "Reply to last question", replyToLast));
  }
  shown.suggestions.forEach((reply, index) => {
    tiles.push(
      <SelectableTile
        key={"reply-" + reply.text}
        id={sectionId + "/suggestion-" + index}
        sectionId={sectionId}
        label={reply.text + (reply.selectionCount !== undefined ? ` Chosen ${reply.selectionCount} ${reply.selectionCount === 1 ? "time" : "times"}.` : "") + " " + sourceLabels[reply.origin]}
        onActivate={() =>
          playback.select(reply.text, reply.origin, shown.question)
        }
      >
        {reply.text}
        <SourceBadge {...reply} />
      </SelectableTile>,
    );
  });
  // Fixed answers stay available while AI replies load or when none fit.
  // Only an answer is learned with the question; "One moment" and "say that again" are not replies to it.
  if (shown.question) {
    const offered = new Set(shown.suggestions.map((reply) => reply.text.toLowerCase()));
    for (const quick of quickAnswers) {
      if (offered.has(quick.text.toLowerCase())) continue;
      tiles.push(
        action(quick.id, quick.text, () =>
          playback.select(
            quick.text,
            "saved-phrase",
            quick.answer ? shown.question : undefined,
          ),
        ),
      );
    }
  }
  // A helper's decision: after the answers, so the patient's choices come first.
  if (display.offerCloud) {
    tiles.push(
      action("allow-cloud", "Allow Cloud AI Predictions", () =>
        setDialog(true),
      ),
    );
  }
  if (shown.requested && shown.suggestions.length < 4) {
    tiles.push(action("more", "More options", () => navigate("/phrases")));
  }
  if (shown.requested && shown.phase === "result") {
    tiles.push(action("different", "Different replies", replyToLast));
  }
  if (frame && shown.question.length > 100)
    tiles.push(action("read", "Read question", () => setReading(true)));
  if (frame && shown.question)
    tiles.push(
      action("write", "Build a reply", () => {
        listeningSessionFor(services).pauseForWriting();
        navigate("/keyboard?reply=words");
      }),
    );
  tiles.push(
    action(
      "question",
      shown.question ? "Correct question" : "Enter a question",
      () => {
        setQuestionDraft(shown.question);
        setEditing(true);
      },
    ),
  );
  tiles.push(
    action("personalization", "Personalize replies", () => navigate("/settings?section=Personalization")),
  );
  tiles.push(
    action("ai-settings", "AI settings", () =>
      navigate("/settings?section=On-device+AI"),
    ),
  );
  if (
    ["error", "network-unavailable", "cloud-unavailable", "timed-out"].includes(shown.phase) ||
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
      {reading ? (
        <PagedText
          text={shown.question}
          sectionId={sectionId}
          onClose={() => setReading(false)}
        />
      ) : editing ? (
        <QuestionEditor
          initial={questionDraft}
          compact={compact}
          onClose={() => setEditing(false)}
        />
      ) : dialog ? (
        <CloudConsentDialog
          sectionId={sectionId}
          compact={compact}
          onClose={() => setDialog(false)}
        />
      ) : (
        <>
          <p className={styles.replyRoute} role="status">
            {routeStatus({
              mode: prefs?.privacyMode ?? "private",
              cloudText: !!prefs?.consent.cloudText,
              model,
              origins: shown.suggestions.map((reply) => reply.origin),
              questionViaCloud: !demo && !!shown.question && listeningSessionFor(services).heardByCloud(shown.question),
            })}
          </p>
          {shown.question && (
            <div className={styles.questionCard}>
              <span className={styles.questionLabel}>
                {demo ? "Sample question · microphone off" : "Question to answer"}
              </span>
              <p>
                {frame && shown.question.length > 100
                  ? Array.from(shown.question).slice(0, 90).join("") + "…"
                  : shown.question}
              </p>
              <span className={styles.replyHint}>Choose a reply below to say it aloud.</span>
            </div>
          )}
          {shown.profileSummary && <p>{shown.profileSummary}</p>}
          {display.offerCloud && shown.phase !== "permission-required" && (
            <StatePanel state="model-unavailable" />
          )}
          {shown.phase === "error" && (
            <p role="status">Something went wrong.</p>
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
          <div className={compact ? styles.quadrants : styles.grid}>
            {visible}
          </div>
          {method === "head" &&
            !frame &&
            action("sections", "Back to sections", () =>
              selection.exitSection(),
            )}
        </>
      )}
    </section>
  );
}
