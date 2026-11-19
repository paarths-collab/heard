import { describe, expect, it } from "vitest";
import { Segmenter, type SegmentEvent } from "./segmenter";

const QUIET = 0.01;
const LOUD = 0.2;
const STEP = 50;

/** Feeds `level` for `ms` and returns the events with their time. */
function feed(s: Segmenter, clock: { t: number }, level: number, ms: number) {
  const out: { at: number; event: SegmentEvent }[] = [];
  for (let end = clock.t + ms; clock.t < end; clock.t += STEP) {
    for (const event of s.push(level, clock.t)) out.push({ at: clock.t, event });
  }
  return out;
}

function calibrated(autoStart = true) {
  const s = new Segmenter(autoStart);
  const clock = { t: 0 };
  const events = feed(s, clock, QUIET, 1050);
  return { s, clock, events };
}

describe("Segmenter", () => {
  it("measures the noise floor for about one second before listening", () => {
    const s = new Segmenter();
    const clock = { t: 0 };
    expect(feed(s, clock, LOUD, 950)).toEqual([]);
    expect(s.state).toBe("calibrating");
    const { events } = calibrated();
    expect(events).toEqual([
      { at: 1000, event: { type: "calibrated", threshold: expect.closeTo(0.025) } },
    ]);
  });

  it("sets the threshold above a noisy floor", () => {
    const s = new Segmenter();
    const clock = { t: 0 };
    const [first] = feed(s, clock, 0.1, 1050);
    expect(first?.event).toEqual({ type: "calibrated", threshold: expect.closeTo(0.25) });
    expect(feed(s, clock, 0.2, 500)).toEqual([]);
  });

  it("starts above the threshold and ends after 700 ms below it", () => {
    const { s, clock } = calibrated();
    const start = feed(s, clock, LOUD, 1000);
    expect(start.map((e) => e.event)).toEqual([{ type: "start" }]);
    const lastLoud = clock.t - STEP;
    expect(feed(s, clock, QUIET, 650)).toEqual([]);
    const end = feed(s, clock, QUIET, 100);
    expect(end).toEqual([{ at: lastLoud + 700, event: { type: "end", reason: "silence" } }]);
    expect(s.state).toBe("idle");
  });

  it("keeps an utterance going through pauses shorter than 700 ms", () => {
    const { s, clock } = calibrated();
    feed(s, clock, LOUD, 500);
    expect(feed(s, clock, QUIET, 600)).toEqual([]);
    expect(feed(s, clock, LOUD, 500)).toEqual([]);
    expect(s.state).toBe("speech");
  });

  it("ends at 12 seconds", () => {
    const { s, clock } = calibrated();
    const startAt = clock.t;
    const events = feed(s, clock, LOUD, 13_000);
    expect(events).toEqual([
      { at: startAt, event: { type: "start" } },
      { at: startAt + 12_000, event: { type: "end", reason: "max" } },
      { at: startAt + 12_050, event: { type: "start" } },
    ]);
  });

  it("discards clips with under about 400 ms of sound", () => {
    const { s, clock } = calibrated();
    feed(s, clock, LOUD, 300);
    expect(feed(s, clock, QUIET, 800).map((e) => e.event)).toEqual([{ type: "discard" }]);
    feed(s, clock, LOUD, 450);
    expect(feed(s, clock, QUIET, 800).map((e) => e.event)).toEqual([
      { type: "end", reason: "silence" },
    ]);
  });

  it("in manual mode records exactly one utterance per arm", () => {
    const { s, clock } = calibrated(false);
    expect(feed(s, clock, LOUD, 500)).toEqual([]);
    feed(s, clock, QUIET, 800);
    s.arm();
    feed(s, clock, LOUD, 200);
    // A too-short clip does not use up the request.
    expect(feed(s, clock, QUIET, 800).map((e) => e.event)).toEqual([{ type: "discard" }]);
    expect(s.isArmed).toBe(true);
    feed(s, clock, LOUD, 1000);
    expect(feed(s, clock, QUIET, 800).map((e) => e.event)).toEqual([
      { type: "end", reason: "silence" },
    ]);
    expect(s.isArmed).toBe(false);
    expect(feed(s, clock, LOUD, 1000)).toEqual([]);
  });

  it("pausing discards the utterance in progress and ignores levels until resumed", () => {
    const { s, clock } = calibrated();
    feed(s, clock, LOUD, 500);
    expect(s.pause()).toEqual([{ type: "discard" }]);
    expect(feed(s, clock, LOUD, 2000)).toEqual([]);
    s.resume();
    expect(feed(s, clock, LOUD, 100).map((e) => e.event)).toEqual([{ type: "start" }]);
  });

  it("restarts calibration when paused before it finished", () => {
    const s = new Segmenter();
    const clock = { t: 0 };
    feed(s, clock, LOUD, 500);
    expect(s.pause()).toEqual([]);
    s.resume();
    expect(s.state).toBe("calibrating");
    expect(feed(s, clock, QUIET, 1050).map((e) => e.event.type)).toEqual(["calibrated"]);
  });
});
