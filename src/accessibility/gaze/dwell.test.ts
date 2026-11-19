import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SelectionController } from "../controller/SelectionController";
import { GazeDwell, gazePanel } from "./dwell";

function setup(count = 4) {
  const controller = new SelectionController();
  controller.registerSection({ id: "choices", label: "Choices" });
  const activate = vi.fn();
  const targets = Array.from({ length: count }, (_, index) => ({
    id: String(index),
    sectionId: "choices",
    label: String(index),
    getRect: () =>
      new DOMRect(
        12 + (index % 2) * 408,
        172 + Math.floor(index / 2) * 188,
        400,
        180,
      ),
    onActivate: () => activate(index),
  }));
  targets.forEach((target) => controller.registerTarget(target));
  return { controller, dwell: new GazeDwell(controller), activate, targets };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("applies hysteresis at the actual grid gutter and confirms once via controller dwell", () => {
  const { controller, dwell, activate } = setup();
  const predict = (x: number, y: number) => {
    dwell.update({ x, y }, 800);
    vi.advanceTimersByTime(200);
  };
  predict(200, 240);
  predict(420, 360);
  expect(controller.getState().dwellTargetId).toBe("0");
  predict(550, 240);
  expect(controller.getState().dwellTargetId).toBe("1");
  for (let i = 0; i < 10; i++) predict(600, 240);
  expect(activate.mock.calls).toEqual([[1]]);
});

it("cancels on a null prediction, a stalled stream, an empty slot or a disabled target", () => {
  const { controller, dwell, activate, targets } = setup(3);
  controller.registerTarget({ ...targets[1]!, disabled: true });
  for (const next of [null, { x: 600, y: 450 }, { x: 600, y: 250 }]) {
    dwell.update({ x: 100, y: 220 }, 800);
    expect(controller.getState().dwellTargetId).toBe("0");
    dwell.update(next, 800);
    expect(controller.getState().dwellTargetId).toBeNull();
  }
  dwell.update({ x: 100, y: 220 }, 800);
  vi.advanceTimersByTime(1000);
  expect(controller.getState().dwellTargetId).toBeNull();
  expect(activate).not.toHaveBeenCalled();
});

it("rejects larger panels, multiple sections, tiny keys and non-grid arrangements", () => {
  const { targets } = setup(5);
  expect(gazePanel(targets)).toBeNull();
  expect(
    gazePanel([targets[0]!, { ...targets[1]!, sectionId: "other" }]),
  ).toBeNull();
  expect(
    gazePanel([{ ...targets[0]!, getRect: () => new DOMRect(0, 0, 80, 120) }]),
  ).toBeNull();
  expect(
    gazePanel(
      targets.slice(0, 3).map((t, i) => ({
        ...t,
        getRect: () => new DOMRect(i * 200, 0, 190, 120),
      })),
    ),
  ).toBeNull();
});
