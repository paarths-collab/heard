import { expect, it } from "vitest";
import { fitGaze, irisFeatures, predictGaze, type Landmark } from "./iris";

/** A synthetic face: irises offset by (dx, dy) inside 0.1-wide eyes, nose at (nx, ny). */
function face(dx: number, dy: number, nx = 0.5, ny = 0.55, open = 0.04): Landmark[] {
  const points: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const eye = (outer: number, inner: number, top: number, bottom: number, iris: number, cx: number) => {
    points[outer] = { x: cx - 0.05, y: 0.45 };
    points[inner] = { x: cx + 0.05, y: 0.45 };
    points[top] = { x: cx, y: 0.45 - open / 2 };
    points[bottom] = { x: cx, y: 0.45 + open / 2 };
    points[iris] = { x: cx + dx, y: 0.45 + dy };
  };
  eye(33, 133, 159, 145, 468, 0.4);
  eye(362, 263, 386, 374, 473, 0.6);
  points[1] = { x: nx, y: ny };
  return points;
}

it("measures iris position inside both eyes, with head position", () => {
  expect(irisFeatures(face(0, 0))).toEqual([0.5, 0.5, 0.5, 0.55]);
  const [h, v] = irisFeatures(face(0.02, 0.01))!;
  expect(h).toBeCloseTo(0.7);
  expect(v).toBeCloseTo(0.75);
});

it("reports no features without irises or while eyes are closed", () => {
  expect(irisFeatures(undefined)).toBeNull();
  expect(irisFeatures(face(0, 0).slice(0, 468))).toBeNull();
  expect(irisFeatures(face(0, 0, 0.5, 0.55, 0.005))).toBeNull();
});

it("learns a mapping from calibration samples and predicts the right screen quadrant", () => {
  // Simulated user: looking right moves irises left in the camera image; looking down moves them down.
  const screen = { width: 1200, height: 800 };
  const samples = [0.14, 0.5, 0.86].flatMap((sy) =>
    [0.14, 0.5, 0.86].flatMap((sx) =>
      Array.from({ length: 5 }, (_, k) => {
        const jitter = (k - 2) * 0.0005;
        return {
          features: irisFeatures(face(-(sx - 0.5) * 0.04 + jitter, (sy - 0.5) * 0.016))!,
          x: sx * screen.width,
          y: sy * screen.height,
        };
      }),
    ),
  );
  const model = fitGaze(samples)!;
  expect(model).not.toBeNull();
  for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const) {
    const point = predictGaze(model, irisFeatures(face(-(sx - 0.5) * 0.04, (sy - 0.5) * 0.016))!);
    expect(point.x > screen.width / 2).toBe(sx > 0.5);
    expect(point.y > screen.height / 2).toBe(sy > 0.5);
    expect(Math.abs(point.x - sx * screen.width)).toBeLessThan(60);
  }
});

it("needs a few samples before fitting", () => {
  expect(fitGaze([])).toBeNull();
  expect(fitGaze([{ features: [0.5, 0.5, 0.5, 0.5], x: 0, y: 0 }])).toBeNull();
});
