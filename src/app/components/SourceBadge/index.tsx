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
}: Pick<Suggestion, "origin" | "latencyMs">) {
  return (
    <small className={styles.source}>
      <span>{sourceLabels[origin]}</span>
      {(origin === "device-ai" || origin === "cloud-ai") &&
        latencyMs !== undefined && <span>{Math.round(latencyMs)} ms</span>}
    </small>
  );
}
