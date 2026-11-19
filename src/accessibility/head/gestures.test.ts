import { describe, expect, it } from "vitest";
import {
  DEFAULT_CALIBRATION,
  HeadGestureMachine,
  gestureScore,
  readCalibration,
  thresholds,
  yawFromMatrix,
  type HeadEvent,
  type HeadFrame,
  type HeadSettings,
} from "./gestures";

interface Fixture {
  description: string;
  expected: { moves: ("prev" | "next")[]; selects: number };
  frames: HeadFrame[];
}

const fixtures = import.meta.glob<Fixture>("./__fixtures__/*.json", {
  eager: true,
  import: "default",
});

function fixture(name: string) {
  const found = fixtures[`./__fixtures__/${name}.json`];
  if (!found) throw new Error(`Missing fixture ${name}`);
  return found;
}

const settings: HeadSettings = {
  calibration: { ...DEFAULT_CALIBRATION },
  gesture: "mouthOpen",
  holdMs: 600,
  neutralDwellMs: 2500,
};

function play(frames: HeadFrame[], options: Partial<HeadSettings> = {}) {
  const machine = new HeadGestureMachine({ ...settings, ...options });
  const events: (HeadEvent & { t: number })[] = [];
  for (const frame of frames)
    for (const event of machine.update(frame))
      events.push({ ...event, t: frame.t });
  return { machine, events };
}

describe("recorded sequences", () => {
  it("has fixtures", () => {
    expect(Object.keys(fixtures).length).toBeGreaterThanOrEqual(7);
  });

  for (const [path, fixture] of Object.entries(fixtures)) {
    it(`${path}: ${fixture.description}`, () => {
      const { events } = play(fixture.frames);
      const moves = events.flatMap((e) =>
        e.type === "move" ? [e.direction] : [],
      );
      expect(moves).toEqual(fixture.expected.moves);
      expect(events.filter((e) => e.type === "select")).toHaveLength(
        fixture.expected.selects,
      );
    });
  }

  it("selects after the configured hold, not before", () => {
    const { events } = play(fixture("select-held").frames);
    // Mouth opens at 500 ms; 600 ms hold.
    expect(events).toEqual([{ type: "select", t: 1100 }]);
  });

  it("cancels selection progress and reports lost while the camera is covered", () => {
    const frames = fixture("camera-covered-mid-select").frames;
    const machine = new HeadGestureMachine(settings);
    const coveredAt = frames.findIndex((frame) => frame.yaw === null);
    for (const frame of frames.slice(0, coveredAt)) machine.update(frame);
    expect(machine.snapshot.selectProgress).toBeGreaterThan(0.5);
    machine.update(frames[coveredAt]!);
    expect(machine.snapshot.tracking).toBe(false);
    expect(machine.snapshot.selectProgress).toBe(0);
  });

  it("re-arms selection once the gesture is released after tracking returns", () => {
    const frames = fixture("camera-covered-mid-select").frames;
    const last = frames.at(-1)!.t;
    const rest = { jawOpen: 0.05 };
    const open = { jawOpen: 0.7 };
    const more: HeadFrame[] = [];
    for (let t = last + 50; t <= last + 300; t += 50)
      more.push({ t, yaw: 0, scores: rest });
    for (let t = last + 350; t <= last + 1100; t += 50)
      more.push({ t, yaw: 0, scores: open });
    expect(
      play([...frames, ...more]).events.filter((e) => e.type === "select"),
    ).toHaveLength(1);
  });
});

describe("HeadGestureMachine", () => {
  const step = (from: number, to: number, yaw: number | null, scores = {}) => {
    const frames: HeadFrame[] = [];
    for (let t = from; t < to; t += 50) frames.push({ t, yaw, scores });
    return frames;
  };

  it("does not select from a gesture made while the head is turned", () => {
    const frames = [
      ...step(0, 300, 0, { jawOpen: 0.05 }),
      ...step(300, 1500, -18, { jawOpen: 0.7 }),
    ];
    expect(play(frames).events).toEqual([
      { type: "move", direction: "next", t: 450 },
    ]);
  });

  it("starts disarmed so an open mouth at start never selects", () => {
    expect(play(step(0, 2000, 0, { jawOpen: 0.7 })).events).toEqual([]);
  });

  it("requires at least one second for long blink", () => {
    const blink = { eyeBlinkLeft: 0.9, eyeBlinkRight: 0.9 };
    const frames = [
      ...step(0, 200, 0, {}),
      ...step(200, 1150, 0, blink),
      ...step(1150, 1500, 0, {}),
    ];
    const calibration = {
      ...DEFAULT_CALIBRATION,
      gestureBaseline: 0.1,
      gesturePeak: 0.9,
    };
    expect(
      play(frames, { gesture: "longBlink", holdMs: 300, calibration }).events,
    ).toEqual([]);
    const longer = [...step(0, 200, 0, {}), ...step(200, 1400, 0, blink)];
    expect(
      play(longer, { gesture: "longBlink", holdMs: 300, calibration }).events,
    ).toEqual([{ type: "select", t: 1200 }]);
  });

  it("neutral dwell selects once after a move, only when chosen", () => {
    const frames = [
      ...step(0, 300, 0),
      ...step(300, 600, -18),
      ...step(600, 8000, 0),
    ];
    const dwell = play(frames, { gesture: "neutralDwell" }).events;
    expect(dwell.filter((e) => e.type === "select")).toEqual([
      { type: "select", t: 3100 },
    ]);
    expect(play(frames).events.filter((e) => e.type === "select")).toEqual([]);
  });

  it("neutral dwell is cancelled by tracking loss", () => {
    const frames = [
      ...step(0, 300, 0),
      ...step(300, 600, -18),
      ...step(600, 2500, 0),
      ...step(2500, 2600, null),
      ...step(2600, 6000, 0),
    ];
    expect(
      play(frames, { gesture: "neutralDwell" }).events.filter(
        (e) => e.type === "select",
      ),
    ).toEqual([]);
  });

  it("higher sensitivity makes smaller turns count", () => {
    const frames = [
      ...step(0, 300, 0),
      ...step(300, 800, -9),
      ...step(800, 1000, 0),
    ];
    expect(play(frames).events).toEqual([]);
    const calibration = { ...DEFAULT_CALIBRATION, sensitivity: 1.5 };
    expect(play(frames, { calibration }).events).toHaveLength(1);
  });

  it("works with calibrations whose left turn has negative yaw", () => {
    const calibration = {
      ...DEFAULT_CALIBRATION,
      neutralYaw: 3,
      leftYaw: -17,
      rightYaw: 23,
    };
    const frames = [
      ...step(0, 300, 3),
      ...step(300, 600, -15),
      ...step(600, 900, 3),
      ...step(900, 1200, 20),
    ];
    expect(
      play(frames, { calibration }).events.map(
        (e) => e.type === "move" && e.direction,
      ),
    ).toEqual(["prev", "next"]);
  });
});

describe("helpers", () => {
  it("scales thresholds with sensitivity and keeps release below trigger", () => {
    const normal = thresholds(1);
    const sensitive = thresholds(2);
    expect(sensitive.turnTrigger).toBeLessThan(normal.turnTrigger);
    expect(normal.turnRelease).toBeLessThan(normal.turnTrigger);
    expect(normal.gestureRelease).toBeLessThan(normal.gestureTrigger);
  });

  it("reads yaw from a column-major rotation matrix", () => {
    const angle = (30 * Math.PI) / 180;
    // Rotation about Y, column-major.
    const m = [
      Math.cos(angle),
      0,
      -Math.sin(angle),
      0,
      0,
      1,
      0,
      0,
      Math.sin(angle),
      0,
      Math.cos(angle),
      0,
      0,
      0,
      -40,
      1,
    ];
    expect(yawFromMatrix(m)).toBeCloseTo(30);
    expect(yawFromMatrix([1, 2])).toBeNull();
  });

  it("scores each selection gesture from blendshapes", () => {
    const scores = {
      jawOpen: 0.4,
      browInnerUp: 0.2,
      browOuterUpLeft: 0.6,
      browOuterUpRight: 0.4,
      eyeBlinkLeft: 0.9,
      eyeBlinkRight: 0.7,
    };
    expect(gestureScore("mouthOpen", scores)).toBe(0.4);
    expect(gestureScore("browRaise", scores)).toBe(0.5);
    expect(gestureScore("longBlink", scores)).toBe(0.7);
    expect(gestureScore("neutralDwell", scores)).toBe(0);
  });

  it("reads stored calibration with defaults and clamps sensitivity", () => {
    expect(readCalibration(null)).toEqual(DEFAULT_CALIBRATION);
    const stored = readCalibration({
      neutralYaw: 2,
      sensitivity: 9,
      leftYaw: Number.NaN,
    });
    expect(stored.neutralYaw).toBe(2);
    expect(stored.sensitivity).toBe(2);
    expect(stored.leftYaw).toBe(DEFAULT_CALIBRATION.leftYaw);
  });
});
