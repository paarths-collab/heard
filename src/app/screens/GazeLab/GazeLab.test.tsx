import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { HeadFrame } from "../../../accessibility/head/gestures";
import type { Landmark } from "../../../accessibility/gaze/iris";
import { renderScreen } from "../../layout/testScreen";

const camera = vi.hoisted(() => ({ onFrame: undefined as ((f: HeadFrame) => void) | undefined, stop: vi.fn() }));
vi.mock("../../../accessibility/head/tracker", () => ({
  startHeadTracker: vi.fn(async (onFrame: (f: HeadFrame) => void) => {
    camera.onFrame = onFrame;
    return { stop: camera.stop };
  }),
}));
afterEach(() => vi.useRealTimers());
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
async function run(ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    act(() => lookAtTarget());
    await act(() => vi.advanceTimersByTimeAsync(50));
  }
}

it("calibrates on simulated eyes and reports accuracy, without speaking", async () => {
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
  await run(4 * 2300 + 200);
  expect(screen.getByText("Ready for eye control")).toBeVisible();
  expect(speech.spoken).toEqual([]);

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop camera" })));
  expect(camera.stop).toHaveBeenCalled();
});
