import { expect, it } from "vitest";
import { computeCalibration, type CalibrationSamples } from "./calibration";

const fill = (value: number, n = 20) =>
  Array.from({ length: n }, (_, i) => value + (i % 3) * 0.1);

const good: CalibrationSamples = {
  neutralYaw: fill(1),
  neutralGesture: fill(0.05),
  leftYaw: fill(19),
  rightYaw: fill(-17),
  gesture: fill(0.7),
};

it("derives neutral, turns and gesture range from medians", () => {
  const result = computeCalibration(good, "mouthOpen");
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.calibration.neutralYaw).toBeCloseTo(1.1);
  expect(result.calibration.leftYaw).toBeCloseTo(19.1);
  expect(result.calibration.rightYaw).toBeCloseTo(-16.9);
  expect(result.calibration.gesturePeak).toBeGreaterThan(0.6);
});

it("fails when the face was not found long enough", () => {
  const result = computeCalibration(
    { ...good, leftYaw: fill(19, 3) },
    "mouthOpen",
  );
  expect(result).toEqual({
    ok: false,
    message: "Face not found during the left turn.",
  });
});

it("fails when turns are too small or on the same side", () => {
  expect(
    computeCalibration({ ...good, rightYaw: fill(3) }, "mouthOpen").ok,
  ).toBe(false);
  expect(
    computeCalibration({ ...good, rightYaw: fill(12) }, "mouthOpen").ok,
  ).toBe(false);
});

it("fails when the gesture is not clearly above rest", () => {
  expect(
    computeCalibration({ ...good, gesture: fill(0.05) }, "mouthOpen").ok,
  ).toBe(false);
});

it("needs no gesture sample for neutral dwell", () => {
  expect(computeCalibration({ ...good, gesture: [] }, "neutralDwell").ok).toBe(
    true,
  );
});
