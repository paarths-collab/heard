import { useListening, type ListeningState } from "../../listening";
import styles from "../../listening/listening.module.css";
import { useServices } from "../services/ServicesProvider";

const statusText: Record<ListeningState["status"], string> = {
  off: "Listening off",
  calibrating: "Microphone on · Measuring room noise",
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
      ? "Microphone on · Waiting for the next question"
      : "Microphone on · Select Record next question";
  }
  return statusText[state.status];
}

/** Recording indicator, status, route badge and latest question (shown on every screen). */
export function ListeningSlot() {
  const { state } = useListening(useServices());
  const on = state.status !== "off" && state.status !== "error";
  return (
    <div className={styles.slot} data-on={on} data-status={state.status}>
      <div className={styles.statusRow}>
        <span className={styles.indicator} role="status" aria-label="Listening status">
          {describe(state)}
        </span>
        {state.route && on && (
          <small className={styles.badge} aria-label="Transcription route">
            {routeText[state.route]}
          </small>
        )}
      </div>
      {state.latestQuestion && (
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
