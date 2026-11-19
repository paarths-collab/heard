import { describe, expect, it } from "vitest";
import {
  pixels,
  quadrant,
  scoreValidation,
  trainingPoints,
  validationPoints,
} from "./geometry";

const size = { width: 1000, height: 600 };
const targets = validationPoints.map((p) => pixels(p, size));

describe("gaze coordinates", () => {
  it("maps all four independent validation targets in reading order", () => {
    expect(targets.map((point) => quadrant(point, size))).toEqual([0, 1, 2, 3]);
    expect(trainingPoints).toHaveLength(9);
    for (const point of validationPoints)
      expect(trainingPoints).not.toContainEqual(point);
    expect(quadrant({ x: 500, y: 300 }, size)).toBe(3);
  });
  it("rejects missing, non-finite and out-of-bounds coordinates", () => {
    for (const point of [
      null,
      { x: NaN, y: 10 },
      { x: -1, y: 2 },
      { x: 20, y: 600 },
    ])
      expect(quadrant(point, size, 0)).toBeNull();
  });
  it("holds each axis through jitter and releases beyond both sides of the band", () => {
    expect(quadrant({ x: 510, y: 305 }, size, 0)).toBe(0);
    expect(quadrant({ x: 540, y: 305 }, size, 0)).toBe(1);
    expect(quadrant({ x: 490, y: 325 }, size, 1)).toBe(3);
    expect(quadrant({ x: 460, y: 278 }, size, 3)).toBe(0);
  });
});

describe("held-out validation", () => {
  it("reports Euclidean median pixel error, including wrong quadrant predictions", () => {
    const samples = targets.map((p) => [p, { x: p.x + 6, y: p.y + 8 }]);
    const score = scoreValidation(samples, size);
    expect(score).toMatchObject({ accuracy: 1, median: 5, passed: true });
    expect(score.targets[1]).toEqual({ count: 2, hits: 2, median: 5 });
    expect(
      scoreValidation([[targets[1]!], ...samples.slice(1)], size).targets[0],
    ).toEqual({ count: 1, hits: 0, median: 500 });
  });
  it("counts null predictions as misses and applies the configured threshold inclusively", () => {
    const samples = targets.map((point) => [point, point, point, point, null]);
    expect(scoreValidation(samples, size)).toMatchObject({
      accuracy: 0.8,
      passed: true,
    });
    expect(scoreValidation(samples, size, 0.9).passed).toBe(false);
  });
  it("fails if any target lacks a measured estimate, even with a high overall score", () => {
    expect(scoreValidation([], size)).toMatchObject({
      median: null,
      accuracy: 0,
      passed: false,
    });
    expect(
      scoreValidation(
        targets.slice(0, 3).map((p) => [p]),
        size,
      ),
    ).toMatchObject({ accuracy: 1, passed: false });
    expect(
      scoreValidation(
        targets.map(() => [null, { x: 0, y: NaN }]),
        size,
      ).passed,
    ).toBe(false);
  });
});
