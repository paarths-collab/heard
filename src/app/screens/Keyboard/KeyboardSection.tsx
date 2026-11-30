import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { SelectableTile, useSection } from "../../../accessibility/components";
import type { InputMethod } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";
import styles from "./keyboard.module.css";

export interface KeyTile {
  label: string;
  content?: ReactNode;
  activate(): void;
  disabled?: boolean;
}

interface Props {
  id: string;
  label: string;
  tiles: KeyTile[];
  method: InputMethod;
  expanded: boolean;
  panel?: boolean;
  count(): void;
  back(): void;
}

export function KeyboardSection({
  id,
  label,
  tiles,
  method,
  expanded,
  panel,
  count,
  back,
}: Props) {
  const { selection } = useServices();
  const { focused, active, backFocused } = useSection({ id, label });
  const region = useRef<HTMLElement>(null);
  const [page, setPage] = useState(0);
  const content = tiles.filter((tile) => tile.label !== "Back");
  const returnTile = tiles.find((tile) => tile.label === "Back");
  const paged = !expanded && tiles.length > 4;
  const size = returnTile ? 2 : 3;
  const pages = Math.ceil(content.length / size);
  const visible = paged
    ? [
        ...content.slice((page % pages) * size, ((page % pages) + 1) * size),
        { label: "More options", activate: () => setPage((page + 1) % pages) },
        ...(returnTile ? [returnTile] : []),
      ]
    : tiles;
  useLayoutEffect(() => {
    if (active && (method === "switch" || method === "head")) {
      region.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active, method]);
  const actions = useRef({ count, back });
  useLayoutEffect(() => {
    actions.current = { count, back };
  });

  useLayoutEffect(() => {
    // Choosing a group already entered this panel. Start scanning its keys immediately.
    if (panel) selection.enterSection(id);
    if (method !== "switch" && method !== "head") return;
    let previous = selection.getState();
    return selection.subscribe((state) => {
      const from = previous;
      previous = state;
      if (state.activeSectionId !== id) return;
      if (state.level === "target" && from.level === "section") {
        actions.current.count();
      } else if (
        state.level === "section" &&
        from.level === "target" &&
        from.focusedTargetId === null &&
        from.activeSectionId === id
      ) {
        // The switch adapter provides a virtual Back step after the last tile.
        actions.current.count();
        if (panel) actions.current.back();
      }
    });
  }, [selection, method, panel, id]);

  return (
    <section
      ref={region}
      className={styles.section}
      aria-label={label}
      data-focused={focused}
    >
      <h2>
        {label}{" "}
        <span className={styles.back}>
          {method === "switch" && backFocused ? "Back" : ""}
        </span>
      </h2>
      <div
        className={styles.keys}
        data-gaze={method === "gaze"}
        data-expanded={expanded}
      >
        {visible.map((tile, i) => (
          <SelectableTile
            key={i}
            id={id + "-" + i}
            sectionId={id}
            label={tile.label}
            disabled={tile.disabled}
            onActivate={() => {
              count();
              tile.activate();
            }}
          >
            {tile.content}
          </SelectableTile>
        ))}
      </div>
    </section>
  );
}
