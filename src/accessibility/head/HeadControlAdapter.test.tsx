import { afterEach, expect, it, vi } from "vitest";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { SelectionController } from "../controller/SelectionController";
import { HeadControlAdapter } from "./HeadControlAdapter";
import type { HeadFrame } from "./gestures";

const rest = { jawOpen: 0.05 };
const open = { jawOpen: 0.7 };

function setup() {
  let emit: ((frame: HeadFrame) => void) | undefined;
  const stop = vi.fn();
  const openTracker = vi.fn(async (onFrame: (frame: HeadFrame) => void) => {
    emit = onFrame;
    return { stop };
  });
  const adapter = new HeadControlAdapter(
    new InMemoryPreferencesRepo(),
    openTracker,
  );
  const controller = new SelectionController();
  const activated: string[] = [];
  controller.registerSection({ id: "s1", label: "Replies" });
  controller.registerSection({ id: "s2", label: "Phrases" });
  for (const id of ["a", "b", "c"])
    controller.registerTarget({
      id,
      sectionId: "s1",
      label: id,
      onActivate: () => activated.push(id),
    });
  controller.registerTarget({
    id: "d",
    sectionId: "s2",
    label: "d",
    onActivate: () => activated.push("d"),
  });
  let t = 0;
  const play = (ms: number, yaw: number | null, scores = rest) => {
    for (const end = t + ms; t < end; t += 50) emit?.({ t, yaw, scores });
  };
  return { adapter, controller, activated, play, stop, openTracker };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

it("navigates section then tile with turns and confirms with the selection gesture", async () => {
  vi.useFakeTimers();
  const { adapter, controller, activated, play } = setup();
  await adapter.start(controller);
  expect(controller.getState()).toMatchObject({
    level: "section",
    activeSectionId: "s1",
  });

  play(300, 0);
  expect(adapter.status).toBe("tracking");
  play(300, -18); // right: next section
  play(300, 0);
  expect(controller.getState().activeSectionId).toBe("s2");
  play(300, 18); // left: back to first section
  play(300, 0);
  expect(controller.getState().activeSectionId).toBe("s1");

  play(800, 0, open); // enter section
  play(300, 0);
  expect(controller.getState().level).toBe("target");
  vi.advanceTimersByTime(1000); // cooldown

  play(300, -18); // next tile
  play(300, 0);
  const focused = controller.getState().focusedTargetId;
  play(800, 0, open);
  expect(activated).toEqual([focused]);
  expect(document.querySelector("[data-head-overlay]")).not.toBeNull();
});

it("never activates when the camera is covered mid-gesture", async () => {
  const { adapter, controller, activated, play } = setup();
  await adapter.start(controller);
  play(300, 0);
  play(800, 0, open); // enter section
  play(300, 0);
  controller.setCooldownMs(0);
  play(400, 0, open);
  play(500, null);
  expect(adapter.status).toBe("lost");
  play(1500, 0, open);
  expect(activated).toEqual([]);
});

it("uses Back after the last tile to return to sections", async () => {
  const { adapter, controller, play } = setup();
  controller.setCooldownMs(0);
  await adapter.start(controller);
  play(300, 0);
  play(800, 0, open);
  play(300, 0);
  play(300, 18); // left from first tile wraps to Back
  play(300, 0);
  expect(controller.getState()).toMatchObject({
    level: "target",
    focusedTargetId: null,
  });
  play(800, 0, open);
  expect(controller.getState().level).toBe("section");
});

it("releases the camera on stop and while calibrating", async () => {
  const { adapter, controller, stop, openTracker } = setup();
  await adapter.start(controller);
  adapter.beginCalibration();
  expect(stop).toHaveBeenCalledTimes(1);
  expect(adapter.status).toBe("calibrating");
  adapter.endCalibration();
  await vi.waitFor(() => expect(openTracker).toHaveBeenCalledTimes(2));
  adapter.stop();
  expect(stop).toHaveBeenCalledTimes(2);
  expect(adapter.status).toBe("idle");
  expect(document.querySelector("[data-head-overlay]")).toBeNull();
});

it("releases the camera while the page is hidden and reopens it once visible", async () => {
  const { adapter, controller, stop, openTracker } = setup();
  const setHidden = (hidden: boolean) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  await adapter.start(controller);
  try {
    setHidden(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(adapter.status).toBe("lost");
    // Two quick visibility events share one camera startup.
    setHidden(false);
    setHidden(false);
    await vi.waitFor(() => expect(openTracker).toHaveBeenCalledTimes(2));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(adapter.status).toBe("lost");
    adapter.stop();
    expect(stop).toHaveBeenCalledTimes(2);
  } finally {
    // Restore jsdom's inherited getter.
    delete (document as { hidden?: boolean }).hidden;
  }
});

it("cancels a pending board tracker before calibration takes the camera", async () => {
  let allow!: (tracker: { stop: () => void }) => void;
  const open = vi.fn<typeof import("./tracker").startHeadTracker>(
    () => new Promise((resolve) => { allow = resolve; }),
  );
  const adapter = new HeadControlAdapter(new InMemoryPreferencesRepo(), open);
  const started = adapter.start(new SelectionController());
  await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
  const signal = open.mock.lastCall?.[2];
  expect(signal?.aborted).toBe(false);
  const stop = vi.fn();
  adapter.beginCalibration();
  expect(signal?.aborted).toBe(true);
  allow({ stop });
  await started;
  expect(stop).toHaveBeenCalledOnce();
  expect(adapter.status).toBe("calibrating");
  adapter.stop();
});

it("reports error and rejects when the camera cannot start", async () => {
  const adapter = new HeadControlAdapter(
    new InMemoryPreferencesRepo(),
    async () => {
      throw new Error("denied");
    },
  );
  await expect(adapter.start(new SelectionController())).rejects.toThrow(
    "denied",
  );
  expect(adapter.status).toBe("error");
});
