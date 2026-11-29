import { SelectableTile } from "../../accessibility/components";
import styles from "../layout/communication.module.css";

const labels = {
  ready: "Ready",
  generating: "Generating replies…",
  result: "Result available",
  "model-unavailable":
    "On-device AI isn't available in this browser. Saved communication still works.",
  "network-unavailable":
    "No internet connection. Saved phrases and on-device replies still work.",
  "cloud-unavailable":
    "Cloud AI isn't set up for this device yet. On-device replies and saved phrases still work.",
  "permission-required": "Permission required",
  "timed-out": "AI replies took too long. Retry, choose a saved phrase, or write your reply.",
  error: "Something went wrong.",
};

type StateProps =
  | { state: Exclude<keyof typeof labels, "error"> }
  | { state: "error"; sectionId: string; onRetry(): void };

export function StatePanel(props: StateProps & { message?: string }) {
  return (
    <div className={styles.statePanel}>
      <p role="status">{props.message ?? labels[props.state]}</p>
      {props.state === "error" && (
        <SelectableTile
          id={props.sectionId + "/retry"}
          sectionId={props.sectionId}
          label="Retry"
          onActivate={props.onRetry}
        />
      )}
    </div>
  );
}
