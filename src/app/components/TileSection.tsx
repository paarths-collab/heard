import { useLayoutEffect, useState, type ReactNode } from "react";
import { SelectableTile, useSection } from "../../accessibility/components";
import type { InputMethod } from "../../contracts";
import { useServices } from "../services/ServicesProvider";
import styles from "../layout/communication.module.css";

export interface Choice {
  id: string;
  label: string;
  detail?: string;
  disabled?: boolean;
  onActivate(): void;
}

interface Props {
  id: string;
  label: string;
  choices: Choice[];
  method: InputMethod | null;
  back?: Choice;
  children?: ReactNode;
}

/** One registered section. In gaze mode navigation occupies grid cells too. */
export function TileSection({
  id,
  label,
  choices,
  method,
  back,
  children,
}: Props) {
  const compact = method === "gaze";
  const { selection } = useServices();
  const { focused, backFocused } = useSection({ id, label });
  const [secondPair, setSecondPair] = useState(false);
  // A gaze panel already represents the section the user chose.
  useLayoutEffect(() => {
    if (compact) selection.enterSection(id);
  }, [compact, id, selection]);

  let visible = choices;
  if (compact && back && choices.length === 4) {
    visible = secondPair ? choices.slice(2) : choices.slice(0, 2);
    visible = [
      ...visible,
      {
        id: secondPair ? "previous-choices" : "more-choices",
        label: secondPair ? "Previous options" : "More options",
        onActivate: () => setSecondPair(!secondPair),
      },
    ];
  }
  if (back) visible = [...visible, back];

  return (
    <section
      className={styles.section}
      aria-labelledby={id}
      data-focused={focused}
    >
      <div className={styles.sectionHeading}>
        <h2 id={id}>{label}</h2>
        <span className={styles.backFocus}>
          {backFocused && method === "switch" ? "Back" : ""}
        </span>
      </div>
      {children}
      <div
        key={visible.map((choice) => choice.id).join("|")}
        className={compact ? styles.quadrants : styles.grid}
      >
        {visible.map(({ id: choiceId, detail, ...choice }) => (
          <SelectableTile
            key={choiceId}
            id={id + "/" + choiceId}
            sectionId={id}
            {...choice}
          >
            <span>{choice.label}</span>
            {detail && <small className={styles.detail}>{detail}</small>}
          </SelectableTile>
        ))}
      </div>
      {method === "head" && (
        <SelectableTile
          id={id + "/sections"}
          sectionId={id}
          label="Back to sections"
          onActivate={() => selection.exitSection()}
        />
      )}
    </section>
  );
}
