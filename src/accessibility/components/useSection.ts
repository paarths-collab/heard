import { useLayoutEffect, useRef } from "react";
import type { Section } from "../../contracts";
import { useSelection } from "./useSelection";

export function useSection({ id, label }: Section) {
  const { selection, state } = useSelection();
  const name = useRef(label);
  useLayoutEffect(() => {
    name.current = label;
  }, [label]);
  useLayoutEffect(
    () =>
      selection.registerSection({
        id,
        get label() {
          return name.current;
        },
      }),
    [selection, id],
  );

  const active = state.activeSectionId === id;
  return {
    active,
    focused: active && state.level === "section",
    backFocused:
      active && state.level === "target" && state.focusedTargetId === null,
  };
}
