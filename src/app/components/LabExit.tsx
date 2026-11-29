import { SelectableTile, useSection } from "../../accessibility/components";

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
  useSection({ id: sectionId, label: section });
  return <SelectableTile sectionId={sectionId} id={`${id}-exit-tile`} label={label} onActivate={onExit} />;
}
