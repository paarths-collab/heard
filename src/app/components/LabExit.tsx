import { SelectableTile, useSection } from "../../accessibility/components";
import { useInputMethod } from "../layout/useInputMethod";
import { HelperControls } from "../screens/Settings/Panel";
import styles from "./LabExit.module.css";

interface Props {
  /** Unique prefix for the section and tile ids. */
  id: string;
  /** Section name read out while scanning, for example "Gaze Lab". */
  section: string;
  label: string;
  onExit(): void;
}

/**
 * The way out of a helper lab, registered with the SelectionController so a
 * switch, head or gaze user is never stuck on a page reachable only by mouse.
 */
export function LabExit({ id, section, label, onExit }: Props) {
  const sectionId = `${id}-exit`;
  const { focused } = useSection({ id: sectionId, label: section });
  const method = useInputMethod();
  return (
    <HelperControls pointer={method === "pointer"}>
      <div className={styles.section} data-focused={focused}>
        <SelectableTile
          sectionId={sectionId}
          id={`${id}-exit-tile`}
          label={label}
          onActivate={onExit}
        />
      </div>
    </HelperControls>
  );
}
