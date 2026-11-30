import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GazeDwell } from "../../../accessibility/gaze/dwell";
import type { HeadFrame } from "../../../accessibility/head/gestures";
import type { Landmark } from "../../../accessibility/gaze/iris";
import { renderScreen } from "../../layout/testScreen";

const camera = vi.hoisted(() => ({
  onFrame: undefined as ((f: HeadFrame) => void) | undefined,
  stop: vi.fn(),
  /** When set, the camera finishes opening only once this resolves. */
  gate: undefined as Promise<void> | undefined,
}));
vi.mock("../../../accessibility/head/tracker", () => ({
  startHeadTracker: vi.fn(async (onFrame: (f: HeadFrame) => void) => {
    if (camera.gate) await camera.gate;
    camera.onFrame = onFrame;
    return { stop: camera.stop };
  }),
}));
afterEach(() => {
  vi.useRealTimers();
  camera.gate = undefined;
  camera.stop.mockClear();
});
// jsdom has no canvas; the preview overlay simply draws nothing.
HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as HTMLCanvasElement["getContext"];

function face(dx: number, dy: number): Landmark[] {
  const points: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const eye = (a: number, b: number, top: number, bottom: number, iris: number, cx: number) => {
    points[a] = { x: cx - 0.05, y: 0.45 };
    points[b] = { x: cx + 0.05, y: 0.45 };
    points[top] = { x: cx, y: 0.43 };
    points[bottom] = { x: cx, y: 0.47 };
    points[iris] = { x: cx + dx, y: 0.45 + dy };
  };
  eye(33, 133, 159, 145, 468, 0.4);
  eye(362, 263, 386, 374, 473, 0.6);
  points[1] = { x: 0.5, y: 0.55 };
  return points;
}

// A simulated person who always looks exactly at the current target ring.
let t = 0;
function lookAtTarget() {
  const ring = document.querySelector<HTMLElement>("[class*=target]");
  const match = ring?.style.transform.match(/translate\(([\d.]+)px, ([\d.]+)px\)/);
  const sx = match ? Number(match[1]) / window.innerWidth : 0.5;
  const sy = match ? Number(match[2]) / window.innerHeight : 0.5;
  camera.onFrame!({ t: (t += 50), yaw: 0, points: face(-(sx - 0.5) * 0.04, (sy - 0.5) * 0.016) });
}
async function run(ms: number, missHalf = false) {
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    act(() => {
      if (missHalf && elapsed % 100 === 0)
        camera.onFrame!({ t: (t += 50), yaw: null });
      else lookAtTarget();
    });
    await act(() => vi.advanceTimersByTimeAsync(50));
  }
}

it.each([
  { missHalf: false, result: "Accuracy target met" },
  { missHalf: true, result: "Accuracy below target" },
])("calibrates on simulated eyes and reports $result", async ({ missHalf, result }) => {
  vi.useFakeTimers();
  const { speech } = await renderScreen("/gaze-lab");
  expect(screen.getByRole("heading", { name: "Gaze Lab" })).toBeVisible();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start camera" })));
  act(() => lookAtTarget());
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(screen.getByText("Found")).toBeVisible();
  expect(screen.getByText("Open")).toBeVisible();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Calibrate (9 dots)" })));
  expect(screen.getByText("Look at the dot: 1 of 9")).toBeVisible();
  await run(9 * 1900 + 200);
  expect(screen.getByRole("button", { name: "Measure accuracy" })).toBeEnabled();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Measure accuracy" })));
  await run(4 * 2300 + 200, missHalf);
  expect(screen.getByText(result)).toBeVisible();
  expect(speech.spoken).toEqual([]);

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop camera" })));
  expect(camera.stop).toHaveBeenCalled();
});

it("releases a camera that finishes opening after the helper left the page", async () => {
  let open!: () => void;
  camera.gate = new Promise((resolve) => (open = resolve));
  const { view } = await renderScreen("/gaze-lab");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start camera" })));
  expect(screen.getByRole("button", { name: "Starting camera…" })).toBeDisabled();
  view.unmount();
  expect(camera.stop).not.toHaveBeenCalled();
  await act(async () => open());
  expect(camera.stop).toHaveBeenCalledTimes(1);
});

it("lets a switch user exit while calibration is running and stops the camera", async () => {
  vi.useFakeTimers();
  const { selection, view } = await renderScreen("/gaze-lab", { inputMethod: "switch" });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start camera" })));
  fireEvent.click(screen.getByRole("button", { name: "Calibrate (9 dots)" }));
  expect(screen.getByText("Look at the dot: 1 of 9")).toBeVisible();
  await act(async () => vi.advanceTimersByTimeAsync(1500));
  expect(selection.getState().activeSectionId).toBe("gaze-lab-exit");
  // Scanning: the first press enters the section, the second picks the tile.
  fireEvent.keyDown(window, { key: " " });
  expect(selection.getState().focusedTargetId).toBe("gaze-lab-exit-tile");
  fireEvent.keyDown(window, { key: " " });
  expect(camera.stop).toHaveBeenCalled();
  expect(view.queryByRole("region", { name: "Gaze Lab" })).toBeNull();
});

it("allows a single gaze exit while keeping the lab camera off in gaze mode", async () => {
  vi.useFakeTimers();
  const { selection } = await renderScreen("/gaze-lab", { inputMethod: "gaze" });
  expect(screen.getByRole("button", { name: "Start camera" })).toBeDisabled();
  const exit = screen.getByRole("button", { name: "Back to settings" });
  exit.style.visibility = "visible";
  vi.spyOn(exit, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 150));
  const dwell = new GazeDwell(selection);
  for (let i = 0; i < 8; i++) {
    act(() => dwell.update({ x: 100, y: 75 }, 1500));
    await act(() => vi.advanceTimersByTimeAsync(200));
  }
  expect(screen.getByRole("heading", { name: "Input method" })).toBeVisible();
  act(() => dwell.reset());
});
