import type { Point } from "./geometry";

/** Normalised image coordinates from MediaPipe Face Landmarker (478 points with irises). */
export interface Landmark {
  x: number;
  y: number;
}

// Face mesh indices: eye corners, eyelid midpoints and iris centres.
const EYES = [
  { corners: [33, 133], top: 159, bottom: 145, iris: 468 },
  { corners: [362, 263], top: 386, bottom: 374, iris: 473 },
] as const;
const NOSE_TIP = 1;
/** Eyelid gap below this fraction of eye width counts as closed (a blink). */
const CLOSED_RATIO = 0.12;

/**
 * Where both irises sit inside their eyes, plus head position.
 * Returns `null` without irises or while the eyes are closed.
 * `[horizontal, vertical, noseX, noseY]`; head position lets the fit
 * compensate for small head movements.
 */
export function irisFeatures(points: readonly Landmark[] | undefined): number[] | null {
  if (!points || points.length < 478) return null;
  let horizontal = 0;
  let vertical = 0;
  for (const eye of EYES) {
    const [a, b] = eye.corners.map((index) => points[index]!);
    const left = a!.x <= b!.x ? a! : b!;
    const right = left === a ? b! : a!;
    const top = points[eye.top]!;
    const bottom = points[eye.bottom]!;
    const iris = points[eye.iris]!;
    const width = right.x - left.x;
    const height = bottom.y - top.y;
    if (!(width > 0) || height < width * CLOSED_RATIO) return null;
    horizontal += (iris.x - left.x) / width;
    vertical += (iris.y - top.y) / height;
  }
  const nose = points[NOSE_TIP]!;
  return [horizontal / 2, vertical / 2, nose.x, nose.y];
}

export interface GazeSample {
  features: readonly number[];
  x: number;
  y: number;
}

export interface GazeModel {
  mean: number[];
  scale: number[];
  wx: number[];
  wy: number[];
}

/** Solve a small linear system by Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++)
      if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
    if (Math.abs(a[pivot]![col]!) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row]![col]! / a[col]![col]!;
      for (let k = col; k <= n; k++) a[row]![k]! -= factor * a[col]![k]!;
    }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

/**
 * Ridge regression from standardised features to screen x and y.
 * Small and fast enough to refit after every calibration sample.
 */
export function fitGaze(samples: readonly GazeSample[], lambda = 0.01): GazeModel | null {
  if (samples.length < 3) return null;
  const width = samples[0]!.features.length;
  const mean = Array.from({ length: width }, (_, j) =>
    samples.reduce((sum, s) => sum + s.features[j]!, 0) / samples.length,
  );
  const scale = mean.map((m, j) => {
    const variance =
      samples.reduce((sum, s) => sum + (s.features[j]! - m) ** 2, 0) / samples.length;
    return Math.sqrt(variance) || 1;
  });
  const rows = samples.map((s) => [1, ...s.features.map((f, j) => (f - mean[j]!) / scale[j]!)]);
  const size = width + 1;
  const xtx = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) =>
      rows.reduce((sum, r) => sum + r[i]! * r[j]!, 0) + (i === j && i > 0 ? lambda * samples.length : 0),
    ),
  );
  const fit = (target: (s: GazeSample) => number) =>
    solve(
      xtx,
      Array.from({ length: size }, (_, i) =>
        rows.reduce((sum, r, k) => sum + r[i]! * target(samples[k]!), 0),
      ),
    );
  const wx = fit((s) => s.x);
  const wy = fit((s) => s.y);
  return wx && wy ? { mean, scale, wx, wy } : null;
}

export function predictGaze(model: GazeModel, features: readonly number[]): Point {
  const z = [1, ...features.map((f, j) => (f - model.mean[j]!) / model.scale[j]!)];
  const dot = (w: number[]) => w.reduce((sum, weight, i) => sum + weight * z[i]!, 0);
  return { x: dot(model.wx), y: dot(model.wy) };
}
