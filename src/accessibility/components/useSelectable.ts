import { useLayoutEffect, useRef } from "react";
import type { SelectableTarget } from "../../contracts";
import type { ElementTarget } from "../pointer/PointerDwellAdapter";
import { useSelection } from "./useSelection";

export type SelectableOptions = Omit<SelectableTarget, "getRect">;

export function useSelectable<T extends HTMLElement = HTMLButtonElement>({
  id,
  sectionId,
  label,
  onActivate,
  disabled = false,
}: SelectableOptions) {
  const { selection, state } = useSelection();
  const ref = useRef<T>(null);
  const latest = useRef({ label, onActivate, disabled });
  useLayoutEffect(() => {
    const changed =
      latest.current.label !== label || latest.current.disabled !== disabled;
    latest.current = { label, onActivate, disabled };
    if (changed && selection.getState().dwellTargetId === id)
      selection.cancelDwell();
  }, [id, label, onActivate, disabled, selection]);

  useLayoutEffect(() => {
    const target: ElementTarget = {
      id,
      sectionId,
      get label() {
        return latest.current.label;
      },
      get disabled() {
        return latest.current.disabled;
      },
      onActivate: (method) => latest.current.onActivate(method),
      getRect: () => ref.current?.getBoundingClientRect() ?? null,
      getElement: () => ref.current,
    };
    return selection.registerTarget(target);
  }, [id, sectionId, selection]);

  return {
    ref,
    focused: state.focusedTargetId === id,
    dwellProgress: state.dwellTargetId === id ? state.dwellProgress : 0,
  };
}
