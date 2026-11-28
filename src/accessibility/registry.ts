import type { InputAdapter, PreferencesRepo, SelectionController } from "../contracts";
import { GazeAdapter } from "./gaze/GazeAdapter";
import { HeadControlAdapter } from "./head/HeadControlAdapter";
import { PointerDwellAdapter } from "./pointer/PointerDwellAdapter";
import { SwitchScanningAdapter } from "./switch/SwitchScanningAdapter";

const pointer = new PointerDwellAdapter();
const scanning = new SwitchScanningAdapter();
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
        if (adapter.method === "head" && (pendingHead || gaze.pendingCamera)) {
          await Promise.all([pendingHead, gaze.pendingCamera]);
        }
        if (run !== activation || active !== adapter) return;
        const started = adapter.start(controller);
        if (adapter.method === "head") pendingHead = started.catch(() => {});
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

// Camera ownership stays exclusive across sign-ins. Calibration reads and
// writes through the same preferences instance as the screen that started it.
const registries = new WeakMap<PreferencesRepo, readonly InputAdapter[]>();
export function inputAdaptersFor(preferences: PreferencesRepo): readonly InputAdapter[] {
  let adapters = registries.get(preferences);
  if (!adapters) {
    adapters = [pointer, scanning, new HeadControlAdapter(preferences), gaze].map(exclusive);
    registries.set(preferences, adapters);
  }
  return adapters;
}

export function configureInputTiming(dwellMs: number, scanIntervalMs: number) {
  pointer.setDuration(dwellMs);
  scanning.setDuration(scanIntervalMs);
}
