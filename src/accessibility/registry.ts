import type { InputAdapter, SelectionController } from "../contracts";
import { localStore } from "../storage";
import { HeadControlAdapter } from "./head/HeadControlAdapter";
import { PointerDwellAdapter } from "./pointer/PointerDwellAdapter";
import { SwitchScanningAdapter } from "./switch/SwitchScanningAdapter";

const pointer = new PointerDwellAdapter();
const scanning = new SwitchScanningAdapter();
const head = new HeadControlAdapter(localStore.preferences);
let active: InputAdapter | undefined;

// Use the same ownership rule for every registry entry, including camera adapters.
function exclusive(adapter: InputAdapter): InputAdapter {
  return {
    id: adapter.id,
    method: adapter.method,
    label: adapter.label,
    get status() {
      return adapter.status;
    },
    get CalibrationComponent() {
      return adapter.CalibrationComponent;
    },
    onStatusChange: (listener) => adapter.onStatusChange(listener),
    async start(controller: SelectionController) {
      active?.stop();
      active = adapter;
      controller.exitSection();
      try {
        await adapter.start(controller);
      } catch (error) {
        if (active === adapter) this.stop();
        throw error;
      }
    },
    stop() {
      if (active === adapter) {
        active = undefined;
        adapter.stop();
      }
    },
  };
}

export const inputAdapters: readonly InputAdapter[] = [
  pointer,
  scanning,
  head,
].map(exclusive);

export function configureInputTiming(dwellMs: number, scanIntervalMs: number) {
  pointer.setDuration(dwellMs);
  scanning.setDuration(scanIntervalMs);
}
