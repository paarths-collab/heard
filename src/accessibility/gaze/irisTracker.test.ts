import { beforeEach, expect, it, vi } from "vitest";
import type { HeadFrame } from "../head/gestures";
import type { Landmark } from "./iris";
import { openIrisTracker } from "./irisTracker";

const camera = vi.hoisted(() => ({
  onFrame: undefined as ((frame: HeadFrame) => void) | undefined,
  stop: vi.fn(),
}));
vi.mock("../head/tracker", () => ({
  startHeadTracker: vi.fn(async (onFrame: (frame: HeadFrame) => void) => {
    camera.onFrame = onFrame;
    return { stop: camera.stop };
  }),
}));

function face(dx: number, dy: number, open = 0.04): Landmark[] {
  const points: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const eye = (a: number, b: number, top: number, bottom: number, iris: number, cx: number) => {
    points[a] = { x: cx - 0.05, y: 0.45 };
    points[b] = { x: cx + 0.05, y: 0.45 };
    points[top] = { x: cx, y: 0.45 - open / 2 };
    points[bottom] = { x: cx, y: 0.45 + open / 2 };
    points[iris] = { x: cx + dx, y: 0.45 + dy };
  };
  eye(33, 133, 159, 145, 468, 0.4);
  eye(362, 263, 386, 374, 473, 0.6);
  points[1] = { x: 0.5, y: 0.55 };
  return points;
}
// Simulated eyes looking at a normalised screen position.
const lookAt = (sx: number, sy: number) => face(-(sx - 0.5) * 0.04, (sy - 0.5) * 0.016);
let t = 0;
const frame = (points: Landmark[] | undefined, yaw: number | null = 0) =>
  camera.onFrame!({ t: (t += 50), yaw, points });

beforeEach(() => {
  t = 0;
  camera.stop.mockClear();
});

async function calibrated() {
  const predict = vi.fn();
  const signal = new AbortController();
  const tracker = await openIrisTracker(predict, signal.signal);
  for (const sy of [0.14, 0.5, 0.86])
    for (const sx of [0.14, 0.5, 0.86])
      for (let k = 0; k < 3; k++) {
        frame(lookAt(sx, sy));
        tracker.recordScreenPosition(sx * 1000, sy * 800);
      }
  predict.mockClear();
  return { tracker, predict, signal };
}

it("predicts nothing until calibrated, then follows the eyes to the right quadrant", async () => {
  const predict = vi.fn();
  await openIrisTracker(predict, new AbortController().signal);
  frame(lookAt(0.25, 0.25));
  expect(predict).toHaveBeenLastCalledWith(null);

  const run = await calibrated();
  for (let i = 0; i < 10; i++) frame(lookAt(0.75, 0.75));
  const point = run.predict.mock.lastCall![0];
  expect(point.x).toBeGreaterThan(500);
  expect(point.y).toBeGreaterThan(400);
});

it("holds the last position through a short blink but reports a lost face", async () => {
  const { predict } = await calibrated();
  frame(lookAt(0.25, 0.25));
  frame(face(0, 0, 0.002)); // eyes closed, 50 ms
  expect(predict.mock.lastCall![0]).not.toBeNull();
  for (let i = 0; i < 10; i++) frame(face(0, 0, 0.002)); // closed for 550 ms
  expect(predict).toHaveBeenLastCalledWith(null);
  frame(lookAt(0.25, 0.25));
  frame(undefined, null); // face lost
  expect(predict).toHaveBeenLastCalledWith(null);
});

it("pauses, resumes and releases the camera when aborted", async () => {
  const { tracker, predict, signal } = await calibrated();
  tracker.pause();
  frame(lookAt(0.25, 0.25));
  expect(predict).not.toHaveBeenCalled();
  await tracker.resume();
  frame(lookAt(0.25, 0.25));
  expect(predict).toHaveBeenCalled();
  signal.abort();
  expect(camera.stop).toHaveBeenCalledOnce();
});
