import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureInputTiming, inputAdaptersFor } from "../registry";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { SelectionController } from "./SelectionController";

const inputAdapters = inputAdaptersFor(new InMemoryPreferencesRepo());
const pointer = inputAdapters.find((a) => a.method === "pointer")!;
const scanning = inputAdapters.find((a) => a.method === "switch")!;

function fixture() {
  const controller = new SelectionController();
  const activate = vi.fn();
  for (const id of ["a", "b"]) {
    controller.registerSection({ id, label: id });
    for (const x of [0, 1]) {
      const targetId = id + x;
      controller.registerTarget({
        id: targetId,
        label: targetId,
        sectionId: id,
        onActivate: (method) => activate(targetId, method),
        getRect: () => new DOMRect(120 * x, id === "a" ? 0 : 120, 120, 120),
      });
    }
  }
  return { controller, activate };
}

function move(x: number, y: number) {
  document.dispatchEvent(
    new MouseEvent("pointermove", { clientX: x, clientY: y, bubbles: true }),
  );
}
function key(key: string, repeat = false) {
  window.dispatchEvent(
    new KeyboardEvent("keydown", { key, repeat, cancelable: true }),
  );
}
beforeEach(() => {
  vi.useFakeTimers();
  configureInputTiming(1500, 1500);
});
afterEach(() => {
  for (const adapter of inputAdapters) adapter.stop();
  vi.useRealTimers();
});

describe("pointer dwell", () => {
  it("publishes partial progress and confirms once after 1500 ms on the same tile", async () => {
    const { controller, activate } = fixture();
    const confirm = vi.spyOn(controller, "confirm");
    const progress: number[] = [];
    const off = controller.subscribe((state) =>
      progress.push(state.dwellProgress),
    );
    await pointer.start(controller);
    move(20, 20);
    vi.advanceTimersByTime(750);
    expect(controller.getState().dwellProgress).toBeCloseTo(0.5, 1);
    move(115, 10);
    vi.advanceTimersByTime(749);
    expect(activate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(confirm).toHaveBeenCalledWith("pointer");
    expect(activate).toHaveBeenCalledWith("a0", "pointer");
    expect(progress).toContain(1);
    expect(controller.getState().dwellProgress).toBe(0);
    move(0, 0);
    vi.advanceTimersByTime(5000);
    expect(activate).toHaveBeenCalledTimes(1);
    off();
  });

  it("resets on leave, target change, and window exit", async () => {
    const { controller, activate } = fixture();
    await pointer.start(controller);
    move(1, 1);
    vi.advanceTimersByTime(1400);
    move(300, 0);
    expect(controller.getState()).toMatchObject({
      dwellTargetId: null,
      dwellProgress: 0,
    });
    move(1, 1);
    vi.advanceTimersByTime(1400);
    move(120, 0);
    vi.advanceTimersByTime(1400);
    document.dispatchEvent(
      new MouseEvent("pointerout", { relatedTarget: null }),
    );
    vi.advanceTimersByTime(3000);
    expect(activate).not.toHaveBeenCalled();
    move(239, 0);
    vi.advanceTimersByTime(1500);
    expect(activate).toHaveBeenCalledExactlyOnceWith("a1", "pointer");
  });

  it.each([
    [5, 800],
    [4500, 3000],
  ])("clamps dwell %i to %i ms", async (setting, expected) => {
    configureInputTiming(setting, 1500);
    const { controller, activate } = fixture();
    await pointer.start(controller);
    move(0, 0);
    vi.advanceTimersByTime(expected - 1);
    expect(activate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(activate).toHaveBeenCalledOnce();
  });
});

describe("controller", () => {
  it("blocks duplicate and reentrant confirmation for 600 ms, including after focus changes", () => {
    const { controller, activate } = fixture();
    activate.mockImplementation(() =>
      expect(controller.confirm("head")).toBe(false),
    );
    controller.focus("a0");
    expect(controller.confirm("pointer")).toBe(true);
    controller.focus("a1");
    vi.advanceTimersByTime(599);
    expect(controller.confirm("pointer")).toBe(false);
    vi.advanceTimersByTime(1);
    expect(controller.confirm("pointer")).toBe(true);
    expect(activate).toHaveBeenCalledTimes(2);
  });

  it.each(["head", "gaze"] as const)(
    "navigates sections and targets in both directions for %s",
    (method) => {
      const { controller, activate } = fixture();
      controller.moveFocus("prev");
      expect(controller.getState().activeSectionId).toBe("b");
      controller.confirm(method);
      expect(activate).not.toHaveBeenCalled();
      controller.moveFocus("prev");
      expect(controller.getState().focusedTargetId).toBe("b1");
      controller.moveFocus("next");
      controller.confirm(method);
      expect(activate).toHaveBeenCalledExactlyOnceWith("b0", method);
    },
  );

  it("requires section confirmation before a directly hit gaze tile can activate", () => {
    const { controller, activate } = fixture();
    controller.beginDwell(800, "gaze", "b1");
    vi.advanceTimersByTime(800);
    expect(controller.getState()).toMatchObject({
      level: "target",
      activeSectionId: "b",
      focusedTargetId: "b0",
    });
    expect(activate).not.toHaveBeenCalled();
    controller.beginDwell(800, "gaze", "b1");
    vi.advanceTimersByTime(800);
    expect(activate).toHaveBeenCalledExactlyOnceWith("b1", "gaze");
  });

  it("cancels pending actions when a target is disabled, replaced or removed with its section", () => {
    const { controller, activate } = fixture();
    const target = {
      id: "c",
      label: "C",
      sectionId: "a",
      disabled: false,
      onActivate: activate,
    };
    const removeOld = controller.registerTarget(target);
    controller.beginDwell(1000, "gaze", "c");
    target.disabled = true;
    vi.advanceTimersByTime(1000);
    expect(controller.getState().dwellTargetId).toBeNull();
    controller.registerTarget({ ...target, disabled: false });
    removeOld();
    expect(controller.getTargets("a").map((t) => t.id)).toContain("c");
    controller.beginDwell(1000, "gaze", "c");
    controller.unregisterSection("a");
    vi.advanceTimersByTime(1000);
    expect(controller.getState()).toMatchObject({
      level: "section",
      activeSectionId: null,
      focusedTargetId: null,
    });
    expect(controller.getTargets("a")).toEqual([]);
    expect(activate).not.toHaveBeenCalled();
  });
});

describe("switch scanning", () => {
  it("cycles through sections, targets and Back, giving each new level a full interval", async () => {
    const { controller, activate } = fixture();
    await scanning.start(controller);
    expect(controller.getState().activeSectionId).toBe("a");
    vi.advanceTimersByTime(1500);
    expect(controller.getState().activeSectionId).toBe("b");
    vi.advanceTimersByTime(2999);
    expect(controller.getState().activeSectionId).toBe("a");
    key(" ");
    key(" ", true);
    vi.advanceTimersByTime(1499);
    expect(controller.getState().focusedTargetId).toBe("a0");
    expect(activate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    key("Enter");
    expect(activate).toHaveBeenCalledExactlyOnceWith("a1", "switch");
    vi.advanceTimersByTime(1500);
    expect(controller.getState()).toMatchObject({
      level: "target",
      focusedTargetId: null,
    });
    vi.advanceTimersByTime(1500);
    expect(controller.getState().focusedTargetId).toBe("a0");
    vi.advanceTimersByTime(3000);
    key(" ");
    expect(controller.getState()).toMatchObject({
      level: "section",
      activeSectionId: "a",
    });
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it.each([
    [10, 800],
    [4500, 3000],
  ])("clamps scan interval %i to %i ms", async (setting, expected) => {
    configureInputTiming(1500, setting);
    const { controller } = fixture();
    await scanning.start(controller);
    vi.advanceTimersByTime(expected - 1);
    expect(controller.getState().activeSectionId).toBe("a");
    vi.advanceTimersByTime(1);
    expect(controller.getState().activeSectionId).toBe("b");
  });

  it("switching adapters releases pending dwell, scanning timers and keyboard listeners", async () => {
    const { controller, activate } = fixture();
    const status = vi.fn();
    const off = pointer.onStatusChange(status);
    await pointer.start(controller);
    move(0, 0);
    vi.advanceTimersByTime(1499);
    await scanning.start(controller);
    expect(status.mock.calls.flat()).toEqual(["idle", "tracking", "idle"]);
    move(120, 120);
    vi.advanceTimersByTime(1500);
    expect(controller.getState()).toMatchObject({
      level: "section",
      activeSectionId: "b",
      dwellTargetId: null,
    });
    await pointer.start(controller);
    const state = controller.getState();
    key("Enter");
    vi.advanceTimersByTime(3000);
    expect(controller.getState()).toBe(state);
    expect(activate).not.toHaveBeenCalled();
    off();
  });
});
