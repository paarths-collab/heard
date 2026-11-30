import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../app/services/ServicesProvider";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { SelectionController } from "../controller/SelectionController";
import { HeadCalibration, type HeadCalibrationHost } from "./HeadCalibration";
import type { HeadFrame } from "./gestures";

beforeEach(() =>
  vi.useFakeTimers({
    toFake: [
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
      "performance",
    ],
  }),
);
afterEach(() => vi.useRealTimers());

function host(preferences: InMemoryPreferencesRepo, gate?: Promise<void>) {
  let emit: ((frame: HeadFrame) => void) | undefined;
  const stop = vi.fn();
  const value: HeadCalibrationHost = {
    preferences,
    beginCalibration: vi.fn(),
    endCalibration: vi.fn(),
    openTracker: vi.fn(async (onFrame) => {
      if (gate) await gate;
      emit = onFrame;
      return { stop };
    }),
  };
  return { value, stop, emit: (frame: HeadFrame) => emit?.(frame) };
}

async function renderCalibration(
  preferences: InMemoryPreferencesRepo,
  gate?: Promise<void>,
) {
  const head = host(preferences, gate);
  const onComplete = vi.fn();
  const view = render(
    <ServicesProvider
      services={{ selection: new SelectionController(), preferences }}
    >
      <HeadCalibration
        adapter={{} as never}
        head={head.value}
        onComplete={onComplete}
        onCancel={vi.fn()}
      />
    </ServicesProvider>,
  );
  await act(async () => {});
  return { ...head, onComplete, view };
}

async function runSteps(
  emit: (frame: HeadFrame) => void,
  yawFor: (text: string) => number | null,
  jaw = 0.7,
) {
  for (let i = 0; i < 300; i++) {
    const text = document.querySelector("p[aria-live]")?.textContent ?? "";
    const yaw = yawFor(text);
    const gesture = text.includes("open your mouth");
    emit({ t: i * 50, yaw, scores: { jawOpen: gesture ? jaw : 0.05 } });
    await act(async () => vi.advanceTimersByTime(50));
  }
}

const turns = (text: string) =>
  text.includes("left") ? 20 : text.includes("right") ? -18 : 0;

it("measures neutral, both turns and the gesture, then stores thresholds", async () => {
  const preferences = new InMemoryPreferencesRepo();
  const { emit, onComplete, value, stop } =
    await renderCalibration(preferences);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  expect(value.beginCalibration).toHaveBeenCalled();
  await runSteps(emit, turns);
  expect(onComplete).toHaveBeenCalledWith({ ok: true });
  expect(stop).toHaveBeenCalled();
  const stored = (await preferences.get()).headCalibration!;
  expect(stored).toMatchObject({
    neutralYaw: 0,
    leftYaw: 20,
    rightYaw: -18,
    sensitivity: 1,
  });
  expect(stored.gesturePeak).toBeCloseTo(0.7);
  expect(
    screen.getByText("Calibration saved. Head control is ready."),
  ).toBeInTheDocument();
});

it("fails without saving when the face is not found", async () => {
  const preferences = new InMemoryPreferencesRepo();
  const { emit, onComplete } = await renderCalibration(preferences);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  await runSteps(emit, () => null);
  expect(onComplete).toHaveBeenCalledWith({
    ok: false,
    message: "Face not found while looking ahead.",
  });
  expect((await preferences.get()).headCalibration).toBeNull();
  const calibration = screen.getByRole("region", {
    name: "Head control calibration",
  });
  expect(within(calibration).getByRole("alert")).toHaveTextContent(
    "Face not found",
  );
});

it("releases the camera and resumes the adapter on unmount", async () => {
  const preferences = new InMemoryPreferencesRepo();
  const { onComplete, value, stop, view } =
    await renderCalibration(preferences);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  await act(async () => vi.advanceTimersByTime(500));
  view.unmount();
  expect(stop).toHaveBeenCalled();
  expect(value.endCalibration).toHaveBeenCalled();
  expect(onComplete).not.toHaveBeenCalled();
});

it("releases a camera that finishes opening after calibration closes", async () => {
  let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  const { onComplete, value, stop, view } = await renderCalibration(
    new InMemoryPreferencesRepo(),
    gate,
  );
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  const signal = vi.mocked(value.openTracker).mock.lastCall?.[2];
  expect(signal?.aborted).toBe(false);
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => open());
  expect(stop).toHaveBeenCalledOnce();
  expect(value.endCalibration).toHaveBeenCalledOnce();
  expect(onComplete).not.toHaveBeenCalled();
});

it("saves sensitivity and the debug overlay toggle", async () => {
  const preferences = new InMemoryPreferencesRepo();
  await renderCalibration(preferences);
  fireEvent.change(screen.getByRole("slider", { name: /Sensitivity/ }), {
    target: { value: "1.5" },
  });
  await act(async () => {});
  fireEvent.click(screen.getByRole("checkbox", { name: /debug overlay/ }));
  await act(async () => {});
  expect((await preferences.get()).headCalibration).toMatchObject({
    sensitivity: 1.5,
    debugOverlay: 1,
  });
});
