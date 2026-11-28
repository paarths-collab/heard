import { useLayoutEffect, useState, type ReactNode } from "react";
import { SelectableTile, useSection } from "../../accessibility/components";
import type { InputMethod } from "../../contracts";
import { useServices } from "../services/ServicesProvider";
import styles from "../layout/communication.module.css";
import { useFrame } from "../layout/FrameContext";

export interface Choice {
  id: string;
  label: string;
  detail?: string;
  pictogram?: string;
  photo?: string;
  hideCaption?: boolean;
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
  const frame = useFrame();
  const compact = method === "gaze" || frame;
  const { selection } = useServices();
  const { focused, backFocused } = useSection({ id, label });
  const [page, setPage] = useState(0);
  // A gaze panel already represents the section the user chose.
  useLayoutEffect(() => {
    if (compact) selection.enterSection(id);
  }, [compact, id, selection, method]);

  let visible = choices;
  const paged = compact && choices.length + Number(!!back) > 4;
  const size = back ? 2 : 3;
  const pages = Math.max(1, Math.ceil(choices.length / size));
  const current = page % pages;
  if (paged) {
    visible = choices.slice(current * size, (current + 1) * size);
    visible = [
      ...visible,
      {
        id: current + 1 === pages ? "previous-choices" : "more-choices",
        label: current + 1 === pages ? "Previous options" : "More options",
        onActivate: () => setPage((current + 1) % pages),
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
        {visible.map(
          ({
            id: choiceId,
            detail,
            pictogram,
            photo,
            hideCaption,
            ...choice
          }) => (
            <SelectableTile
              key={choiceId}
              id={id + "/" + choiceId}
              sectionId={id}
              {...choice}
            >
              {photo && (
                <img className={styles.phrasePhoto} src={photo} alt="" />
              )}
              {!photo && pictogram && (
                <span
                  className={styles.pictogram}
                  data-picture-only={hideCaption}
                  aria-hidden="true"
                >
                  {pictogram}
                </span>
              )}
              {!hideCaption && <span>{choice.label}</span>}
              {!hideCaption && detail && (
                <small className={styles.detail}>{detail}</small>
              )}
            </SelectableTile>
          ),
        )}
      </div>
      {method === "head" && !frame && (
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
