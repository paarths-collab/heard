import type { SuggestionOrigin } from "../../../../contracts";
import styles from "./abbreviation.module.css";

export const sourceLabels: Record<SuggestionOrigin, string> = {
  "saved-phrase": "Saved phrase",
  history: "Saved phrase",
  "cloud-ai": "Cloud AI",
  "device-ai": "Device AI",
};

export function SourceBadge({
  source,
  latencyMs,
}: {
  source: SuggestionOrigin;
  latencyMs?: number;
}) {
  return (
    <small className={styles.badge}>
      {sourceLabels[source]}
      {latencyMs !== undefined && ` · ${Math.round(latencyMs)} ms`}
    </small>
  );
}
