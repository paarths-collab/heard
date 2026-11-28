import { useListening, type ListeningState } from "../../listening";
import styles from "../../listening/listening.module.css";
import { useServices } from "../services/ServicesProvider";

const statusText: Record<ListeningState["status"], string> = {
  off: "Listening off",
  opening: "Preparing microphone · Allow access if asked",
  writing: "Microphone off · Writing a reply",
  calibrating: "Microphone on · Stay quiet for a moment",
  listening: "Microphone on · Listening",
  recording: "Microphone on · Recording",
  transcribing: "Microphone on · Transcribing",
  error: "Listening off",
};

const routeText = { "local-speech": "Local speech", "cloud-audio": "Cloud audio" };

function describe(state: ListeningState): string {
  if (state.paused) return "Microphone on · Paused while speaking";
  if (state.status === "listening" && state.mode === "manual") {
    return state.waitingForQuestion
      ? "Microphone on · Speak your question now"
      : "Microphone on · Select Record next question";
  }
  return statusText[state.status];
}

/** Recording indicator, status, route badge and latest question (shown on every screen). */
export function ListeningSlot({ compact = false }: { compact?: boolean }) {
  const { state } = useListening(useServices());
  const on = state.status !== "off" && state.status !== "error" && state.status !== "writing" && state.status !== "opening";
  return (
    <div className={styles.slot} data-on={on} data-status={state.status}>
      <div className={styles.statusRow}>
        <span className={styles.indicator} role="status" aria-label="Listening status">
          {compact && on ? (state.paused ? "Listening paused" : "Microphone on") : describe(state)}
        </span>
        {state.route && on && (
          <small className={styles.badge} aria-label="Transcription route">
            {routeText[state.route]}
          </small>
        )}
      </div>
      {on && <meter aria-label="Microphone level" min={0} max={100} value={state.level} />}
      {state.latestQuestion && !compact && (
        <p
          className={styles.question}
          data-addressed={state.latestAddressed}
          title={state.latestQuestion}
        >
          {state.latestAddressed ? "Question for you: " : "Heard: "}
          {state.latestQuestion}
        </p>
      )}
      {state.message && (
        <p className={styles.message} role="alert">
          {state.message}
        </p>
      )}
    </div>
  );
}
