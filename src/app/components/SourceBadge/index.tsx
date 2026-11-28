import type { Suggestion } from "../../../contracts";
import styles from "./badge.module.css";

export const sourceLabels = {
  "device-ai": "Device AI",
  "cloud-ai": "Cloud AI",
  "saved-phrase": "Saved phrase",
  history: "Selected history",
};

export function SourceBadge({
  origin,
  latencyMs,
  selectionCount,
}: Pick<Suggestion, "origin" | "latencyMs" | "selectionCount">) {
  return (
    <small className={styles.source}>
      <span>{sourceLabels[origin]}</span>
      {selectionCount !== undefined && <span>Chosen {selectionCount} {selectionCount === 1 ? "time" : "times"}</span>}
      {(origin === "device-ai" || origin === "cloud-ai") &&
        latencyMs !== undefined && <span>{Math.round(latencyMs)} ms</span>}
    </small>
  );
}
