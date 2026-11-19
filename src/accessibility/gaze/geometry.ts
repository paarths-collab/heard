export interface Point {
  x: number;
  y: number;
}
export interface Viewport {
  width: number;
  height: number;
}
export type Quadrant = 0 | 1 | 2 | 3;

export function quadrant(
  point: Point | null,
  { width, height }: Viewport,
  previous: Quadrant | null = null,
): Quadrant | null {
  if (
    !point ||
    !(point.x >= 0 && point.x < width && point.y >= 0 && point.y < height)
  )
    return null;

  // Keep the previous side independently on each axis within 3% of its midline.
  const right =
    previous !== null && Math.abs(point.x - width / 2) < width * 0.03
      ? previous % 2 === 1
      : point.x >= width / 2;
  const bottom =
    previous !== null && Math.abs(point.y - height / 2) < height * 0.03
      ? previous >= 2
      : point.y >= height / 2;
  return bottom ? (right ? 3 : 2) : right ? 1 : 0;
}

export const trainingPoints = [0.14, 0.5, 0.86].flatMap((y) =>
  [0.14, 0.5, 0.86].map((x) => ({ x, y })),
);
export const validationPoints = [0.25, 0.75].flatMap((y) =>
  [0.25, 0.75].map((x) => ({ x, y })),
);

export function pixels(point: Point, size: Viewport): Point {
  return { x: point.x * size.width, y: point.y * size.height };
}

export function scoreValidation(
  samples: readonly (readonly (Point | null)[])[],
  size: Viewport,
  threshold = 0.8,
) {
  let correct = 0;
  let total = 0;
  const errors: number[] = [];
  const targets = validationPoints.map((point, index) => {
    const expected = pixels(point, size);
    const predictions = samples[index] ?? [];
    let hits = 0;
    const distances: number[] = [];
    for (const prediction of predictions) {
      if (
        !prediction ||
        !Number.isFinite(prediction.x) ||
        !Number.isFinite(prediction.y)
      )
        continue;
      distances.push(
        Math.hypot(prediction.x - expected.x, prediction.y - expected.y),
      );
      if (quadrant(prediction, size) === index) hits++;
    }
    errors.push(...distances);
    correct += hits;
    total += predictions.length;
    return { count: predictions.length, hits, median: median(distances) };
  });
  const accuracy = total ? correct / total : 0;
  return {
    targets,
    accuracy,
    median: median(errors),
    threshold,
    passed:
      targets.every((target) => target.median !== null) &&
      accuracy >= threshold,
  };
}

function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return (values[mid]! + values[Math.floor((values.length - 1) / 2)]!) / 2;
}
