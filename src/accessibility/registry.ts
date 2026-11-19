import type { InputAdapter, SelectionController } from "../contracts";
import { localStore } from "../storage";
import { GazeAdapter } from "./gaze/GazeAdapter";
import { HeadControlAdapter } from "./head/HeadControlAdapter";
import { PointerDwellAdapter } from "./pointer/PointerDwellAdapter";
import { SwitchScanningAdapter } from "./switch/SwitchScanningAdapter";

const pointer = new PointerDwellAdapter();
const scanning = new SwitchScanningAdapter();
const head = new HeadControlAdapter(localStore.preferences);
let pendingHead: Promise<void> | undefined;
const gaze = new GazeAdapter(() => pendingHead);
let activation = 0;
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
      const run = ++activation;
      active?.stop();
      active = adapter;
      controller.exitSection();
      try {
        if (adapter === head && (pendingHead || gaze.pendingCamera)) {
          await Promise.all([pendingHead, gaze.pendingCamera]);
        }
        if (run !== activation || active !== adapter) return;
        const started = adapter.start(controller);
        if (adapter === head) pendingHead = started.catch(() => {});
        await started;
      } catch (error) {
        if (run === activation && active === adapter) this.stop();
        throw error;
      }
    },
    stop() {
      if (active === adapter) {
        activation++;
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
  gaze,
].map(exclusive);

export function configureInputTiming(dwellMs: number, scanIntervalMs: number) {
  pointer.setDuration(dwellMs);
  scanning.setDuration(scanIntervalMs);
}
