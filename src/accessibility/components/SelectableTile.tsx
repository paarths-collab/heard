import type { ReactNode } from "react";
import { useSelectable, type SelectableOptions } from "./useSelectable";
import styles from "./selection.module.css";

export function SelectableTile(
  props: SelectableOptions & { children?: ReactNode },
) {
  const { ref, focused, dwellProgress } = useSelectable(props);
  return (
    <button
      type="button"
      ref={ref}
      className={styles.tile}
      data-focused={focused}
      aria-label={props.label}
      aria-disabled={props.disabled}
    >
      {props.children ?? props.label}
      <svg className={styles.progress} aria-hidden="true" viewBox="0 0 32 32">
        <circle
          cx="16"
          cy="16"
          r="13"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={1 - dwellProgress}
        />
      </svg>
    </button>
  );
}
