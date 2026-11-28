import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import webgazer from "webgazer";
import { ServicesProvider } from "../../app/services/ServicesProvider";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { inputAdaptersFor } from "../registry";
import { SelectionController } from "../controller/SelectionController";
import { HeadControlAdapter } from "../head/HeadControlAdapter";
import { pixels, trainingPoints, validationPoints } from "./geometry";

vi.mock("webgazer", () => ({
  default: {
    params: { videoElementId: "test-gaze-camera" },
    begin: vi.fn(),
    end: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn().mockResolvedValue(undefined),
    showVideo: vi.fn(),
    showFaceOverlay: vi.fn(),
    showFaceFeedbackBox: vi.fn(),
    showPredictionPoints: vi.fn(),
    clearData: vi.fn(),
    setGazeListener: vi.fn(),
    clearGazeListener: vi.fn(),
    removeMouseEventListeners: vi.fn(),
    applyKalmanFilter: vi.fn(),
    saveDataAcrossSessions: vi.fn(),
    recordScreenPosition: vi.fn(),
  },
}));

const gaze = inputAdaptersFor(new InMemoryPreferencesRepo()).find((adapter) => adapter.method === "gaze")!;
const Calibration = gaze.CalibrationComponent!;
const stopTrack = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(webgazer.begin).mockImplementation(async () => {
    const video = document.createElement("video");
    video.id = webgazer.params.videoElementId;
    const track = Object.assign(new EventTarget(), { stop: stopTrack });
    Object.defineProperty(video, "srcObject", {
      value: { getTracks: () => [track], getVideoTracks: () => [track] },
    });
    document.body.append(video);
  });
  vi.mocked(webgazer.end).mockImplementation(() =>
    document.getElementById(webgazer.params.videoElementId)?.remove(),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function mount(save = false) {
  const preferences = new InMemoryPreferencesRepo({
    gazeSaveAcrossSessions: save,
  });
  const selection = new SelectionController();
  const complete = vi.fn();
  const cancel = vi.fn();
  const view = render(
    <ServicesProvider services={{ preferences, selection }}>
      <Calibration adapter={gaze} onComplete={complete} onCancel={cancel} />
    </ServicesProvider>,
  );
  const start = await screen.findByRole("button", {
    name: "Start calibration",
  });
  vi.useFakeTimers();
  await act(async () => fireEvent.click(start));
  return { ...view, preferences, selection, complete, cancel };
}
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const size = () => ({ width: window.innerWidth, height: window.innerHeight });

async function measure(passes: boolean) {
  const prediction = vi.mocked(webgazer.setGazeListener).mock.lastCall![0];
  for (const target of trainingPoints) {
    const { x, y } = pixels(target, size());
    advance(799);
    const before = vi.mocked(webgazer.recordScreenPosition).mock.calls.length;
    advance(1501);
    expect(
      vi.mocked(webgazer.recordScreenPosition).mock.calls.slice(before),
    ).toEqual(Array.from({ length: 15 }, () => [x, y, "click"]));
  }
  for (const target of validationPoints) {
    advance(800);
    prediction(passes ? pixels(target, size()) : null);
    advance(2000);
  }
  expect(webgazer.recordScreenPosition).toHaveBeenCalledTimes(135);
}

it("trains on nine points, measures four different points, then allows controller dwell", async () => {
  const { selection, complete, unmount } = await mount();
  expect(webgazer.saveDataAcrossSessions).toHaveBeenCalledWith(false);
  expect(webgazer.applyKalmanFilter).toHaveBeenCalledWith(true);
  for (const hide of [
    webgazer.showVideo,
    webgazer.showFaceOverlay,
    webgazer.showFaceFeedbackBox,
    webgazer.showPredictionPoints,
  ])
    expect(hide).toHaveBeenCalledWith(false);
  expect(webgazer.removeMouseEventListeners).toHaveBeenCalled();
  expect(gaze.status).toBe("calibrating");
  await measure(true);
  expect(screen.getByText("Validation passed")).toBeVisible();
  expect(screen.getByText(/100.0% in the correct quadrant/)).toHaveTextContent(
    "Median error 0 px",
  );
  expect(complete).not.toHaveBeenCalled();
  act(() => fireEvent.click(screen.getByRole("button", { name: "Continue" })));
  expect(complete).toHaveBeenCalledWith({ ok: true, accuracy: 1 });

  // Simulate the route shell replacing calibration with a communication grid.
  const activate = vi.fn();
  const clearSection = selection.registerSection({ id: "home", label: "Home" });
  for (const item of selection.getTargets("gaze-calibration"))
    selection.unregisterTarget(item.id);
  selection.registerTarget({
    id: "choice",
    sectionId: "home",
    label: "Choice",
    onActivate: activate,
    getRect: () => new DOMRect(0, 0, 300, 300),
  });
  const visibility = vi.spyOn(document, "hidden", "get");
  visibility.mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(webgazer.pause).toHaveBeenCalled();
  visibility.mockReturnValue(false);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(webgazer.resume).toHaveBeenCalled();

  advance(selection.cooldownMs);
  const predict = vi.mocked(webgazer.setGazeListener).mock.lastCall![0];
  for (let i = 0; i < 8; i++) {
    act(() => predict({ x: 100, y: 100 }));
    advance(200);
  }
  expect(activate).toHaveBeenCalledExactlyOnceWith("gaze");
  act(clearSection);
  unmount();
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(webgazer.end).toHaveBeenCalledOnce();
});

it("keeps selection disabled after missing predictions and offers working fallback controls", async () => {
  const { preferences, complete } = await mount(true);
  expect(webgazer.saveDataAcrossSessions).toHaveBeenCalledWith(true);
  await measure(false);
  expect(screen.getByText("Validation failed")).toBeVisible();
  expect(gaze.status).toBe("error");
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "Head control" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: "External eye tracker" }),
  ).toBeVisible();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Switch scanning" })),
  );
  expect((await preferences.get()).inputMethod).toBe("switch");
  expect(complete).toHaveBeenCalledWith(
    expect.objectContaining({ ok: false, accuracy: 0 }),
  );
});

it("aborts a hidden training target and cannot record or pass in the background", async () => {
  const { complete } = await mount();
  advance(900);
  const count = vi.mocked(webgazer.recordScreenPosition).mock.calls.length;
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  advance(60000);
  expect(webgazer.recordScreenPosition).toHaveBeenCalledTimes(count);
  expect(complete).not.toHaveBeenCalled();
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(screen.getByText(/Calibration was interrupted/)).toBeVisible();
});

it("drains a pending camera request before the registry starts head control", async () => {
  const begin = vi.mocked(webgazer.begin).getMockImplementation()!;
  let allow!: () => void;
  vi.mocked(webgazer.begin).mockImplementation(async () => {
    await new Promise<void>((resolve) => {
      allow = resolve;
    });
    return begin();
  });
  const headStart = vi
    .spyOn(HeadControlAdapter.prototype, "start")
    .mockImplementation(async () => {
      expect(stopTrack).toHaveBeenCalledOnce();
    });
  const { preferences, complete } = await mount();
  await act(async () => {
    await preferences.update({ inputMethod: "head" });
  });
  expect(headStart).not.toHaveBeenCalled();
  await act(async () => allow());
  expect(headStart).toHaveBeenCalledOnce();
  expect(webgazer.end).toHaveBeenCalledOnce();
  expect(complete).not.toHaveBeenCalled();
});
