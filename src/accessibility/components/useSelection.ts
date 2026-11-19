import { useCallback, useSyncExternalStore } from "react";
import { useServices } from "../../app/services/ServicesProvider";

export function useSelection() {
  const { selection } = useServices();
  const subscribe = useCallback(
    (notify: () => void) => selection.subscribe(notify),
    [selection],
  );
  const snapshot = useCallback(() => selection.getState(), [selection]);
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { selection, state };
}
