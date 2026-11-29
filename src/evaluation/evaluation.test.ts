import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeAIService } from "../contracts/fakes";
import { DEFAULT_PREFERENCES, type EvaluationRecord } from "../contracts";
import { items } from "./fixture";
import { latency, score, summarize, usage, type Row } from "./metrics";
import { evaluationPreferences, runEvaluation } from "./runner";
import { exportResults, readRuns, saveRun } from "./results";

afterEach(() => {
  vi.useRealTimers();
});

const tea = items[0]!;
const cold = items.find((i) => i.id === "a02")!;
const tiny = [tea, cold];
const row: Row = {
  id: tea.id,
  suggestions: [],
  latencyMs: 0,
  source: "ON_DEVICE",
  review: null,
  error: null,
};

describe("fixed-route fixture scoring", () => {
  it("runs both tasks sequentially, uses only fixture context, and computes physical selections", async () => {
    vi.useFakeTimers();
    // Each fake's first result is on device. Their separate delays measure each task.
    const replies = new FakeAIService({
      delayMs: 20,
      replies: ["A", "B", "C", "YES please!"],
    });
    const abbr = new FakeAIService({
      delayMs: 80,
      expansions: { iac: ["I am cold."] },
    });
    const ai = {
      generateReplies: vi.fn(replies.generateReplies.bind(replies)),
      expandAbbreviation: vi.fn(abbr.expandAbbreviation.bind(abbr)),
    };
    const controller = new AbortController();
    const progress = vi.fn();
    const pending = runEvaluation(
      "ONLY_ON_DEVICE",
      tiny,
      ai,
      controller.signal,
      progress,
    );
    expect(ai.expandAbbreviation).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    expect(progress.mock.calls).toEqual([[1]]);
    expect(ai.expandAbbreviation).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(80);
    const run = await pending;
    expect(run.status).toBe("complete");
    expect(progress.mock.calls).toEqual([[1], [2]]);
    expect(ai.generateReplies).toHaveBeenCalledWith(
      {
        question: "Sam, would you like a cup of tea?",
        recentUtterances: [],
        selectedHistory: [],
        phrases: [],
        language: "en",
      },
      controller.signal,
    );
    expect(run.rows.map((r) => r.latencyMs)).toEqual([20, 80]);
    expect(score(tea, run.rows[0]!).rank).toBe(4);
    // "Yes, please." costs 9 letters x 4 + one space x 2.
    // "I am cold." costs 7 letters x 4 + two spaces x 2. "iac" costs 12 + one pick.
    expect(summarize(run, tiny)).toEqual({
      replies: { hits: 1, total: 1 },
      abbreviations: { hits: 1, total: 1 },
      medianMs: 50,
      p95Ms: 80,
      spelling: 70,
      best: 14,
      saved: 56,
      selectionsPerMessage: 7,
    });
  });

  it("limits matches to four and applies reviews only to unmatched reply candidates", () => {
    const unmatched = {
      ...row,
      suggestions: ["Later today.", "No tea.", "A", "B", "Yes, please."],
    };
    expect(score(tea, unmatched)).toMatchObject({
      reviewable: true,
      hit: false,
      saved: 0,
      target: "Yes, please.",
    });
    expect(score(tea, { ...unmatched, review: 1 })).toMatchObject({
      hit: true,
      best: 1,
      target: "No tea.",
    });
    expect(score(tea, { ...unmatched, review: -1 }).hit).toBe(false);
    expect(
      score(cold, { ...row, suggestions: ["I am colder."], review: 0 }),
    ).toMatchObject({ reviewable: false, hit: false, saved: 0 });
    expect(score(cold, { ...row, suggestions: ["  i AM   COLD! "] }).hit).toBe(
      true,
    );
  });

  it("keeps completed rows on stop and excludes a late result", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const ai = new FakeAIService({ delayMs: 20 });
    const pending = runEvaluation(
      "ONLY_ON_DEVICE",
      tiny,
      ai,
      controller.signal,
      () => {},
    );
    await vi.advanceTimersByTimeAsync(20);
    expect(ai.calls.abbreviation).toBe(1);
    controller.abort();
    const run = await pending;
    expect(run.status).toBe("stopped");
    expect(run.rows.map((r) => r.id)).toEqual([tea.id]);
  });

  it("interrupts on a different actual source and keeps invalid output as a scored miss", async () => {
    const signal = new AbortController().signal;
    const run = await runEvaluation(
      "ONLY_ON_DEVICE",
      tiny,
      new FakeAIService(),
      signal,
      () => {},
    );
    expect(run.status).toBe("interrupted");
    expect(run.rows).toHaveLength(1);
    const invalid = await runEvaluation(
      "ONLY_IN_CLOUD",
      tiny,
      new FakeAIService({ failWith: "invalid-output" }),
      signal,
      () => {},
    );
    expect(invalid.status).toBe("complete");
    expect(
      invalid.rows.every(
        (r) => r.error === "invalid-output" && r.source === null,
      ),
    ).toBe(true);
    expect(summarize(invalid, tiny)).toMatchObject({
      saved: 0,
      replies: { hits: 0, total: 1 },
      abbreviations: { hits: 0, total: 1 },
    });
  });

  it("scores without the person's notes, reply style or memory", () => {
    const personal = {
      ...DEFAULT_PREFERENCES,
      historyEnabled: true,
      communicationProfile: {
        style: "brief" as const,
        shareWithCloud: true,
        notes: [{ id: "1", kind: "preference" as const, cues: "tea", text: "I like tea without sugar." }],
      },
    };
    for (const route of ["ONLY_ON_DEVICE", "ONLY_IN_CLOUD"] as const) {
      const view = evaluationPreferences(route, { ...personal, consent: { cloudText: true, cloudAudio: false }, privacyMode: "smartHybrid" });
      expect(view.communicationProfile).toBeUndefined();
      expect(view.historyEnabled).toBe(false);
    }
    expect(personal.communicationProfile.notes).toHaveLength(1);
  });

  it("narrows each live consent read without editing preferences or exposing the display name", () => {
    const allowed = {
      ...DEFAULT_PREFERENCES,
      displayName: "Personal name",
      privacyMode: "smartHybrid" as const,
      consent: { cloudText: true, cloudAudio: false },
    };
    expect(evaluationPreferences("ONLY_ON_DEVICE", allowed).privacyMode).toBe(
      "private",
    );
    expect(evaluationPreferences("ONLY_IN_CLOUD", allowed)).toMatchObject({
      privacyMode: "cloudEnhanced",
      displayName: "Sam",
    });
    expect(allowed).toMatchObject({
      privacyMode: "smartHybrid",
      displayName: "Personal name",
    });
    for (const denied of [
      { ...allowed, privacyMode: "private" as const },
      { ...allowed, consent: { cloudText: false, cloudAudio: true } },
    ]) {
      expect(() => evaluationPreferences("ONLY_IN_CLOUD", denied)).toThrow(
        "consent-required",
      );
    }
  });

  it("round-trips partial results and reviews locally and exports their recalculated metrics", async () => {
    const run = await runEvaluation(
      "ONLY_ON_DEVICE",
      [tea],
      new FakeAIService({ replies: ["Another time."] }),
      new AbortController().signal,
      () => {},
    );
    run.status = "stopped";
    run.rows[0]!.review = 0;
    await saveRun(run);
    const { runs, warning } = await readRuns();
    expect(warning).toBe("");
    expect(runs.ONLY_ON_DEVICE).toEqual(run);
    expect(
      exportResults({ ONLY_ON_DEVICE: runs.ONLY_ON_DEVICE }),
    ).toMatchObject({
      totalItems: 35,
      fixtureVersion: 1,
      runs: [
        {
          status: "stopped",
          rows: [
            {
              humanReview: { accepted: true, candidateRank: 1 },
              rank: null,
              hit: true,
              target: "Another time.",
            },
          ],
          summary: { replies: { hits: 1, total: 1 }, best: 1 },
        },
      ],
    });
    await saveRun({ ...run, status: "complete" });
    expect((await readRuns()).warning).not.toBe("");
  });
  it("merges independent reviews and keeps a newer run when two tabs save", async () => {
    const base = {
      route: "ONLY_IN_CLOUD" as const,
      model: "fixture",
      startedAt: "2025-01-01T12:00:00Z",
      status: "stopped" as const,
      reason: null,
      rows: items.slice(0, 2).map((item) => ({
        ...row,
        id: item.id,
        source: "IN_CLOUD" as const,
        suggestions: ["Later."],
      })),
    };
    await saveRun(base);
    await Promise.all(
      base.rows.map((changed) =>
        saveRun(
          {
            ...base,
            rows: base.rows.map((r) =>
              r.id === changed.id ? { ...r, review: 0 } : r,
            ),
          },
          changed.id,
        ),
      ),
    );
    expect(
      (await readRuns()).runs.ONLY_IN_CLOUD?.rows.map((r) => r.review),
    ).toEqual([0, 0]);
    expect(await saveRun({ ...base, startedAt: "2025-01-02T12:00:00Z" })).toBe(
      true,
    );
    expect(await saveRun(base, base.rows[0]!.id)).toBe(false);
    expect((await readRuns()).runs.ONLY_IN_CLOUD?.rows[0]?.review).toBeNull();
  });
});

it("aggregates only attributable events, distinguishes missing measurements from zero", () => {
  const records: EvaluationRecord[] = [
    ...[0, 10, 20, 30].map((latencyMs) => ({
      at: 0,
      type: "ai-request" as const,
      source: "ON_DEVICE" as const,
      task: "replies" as const,
      latencyMs,
      ok: true,
    })),
    {
      at: 0,
      type: "ai-request",
      source: null,
      task: "replies",
      latencyMs: 200,
      ok: false,
    },
    {
      at: 0,
      type: "ai-request",
      source: "IN_CLOUD",
      task: "abbreviation",
      latencyMs: 60,
      ok: true,
    },
    {
      at: 0,
      type: "audio-transcription",
      route: "cloud-audio",
      latencyMs: 90,
      ok: true,
    },
    { at: 0, type: "phrase-spoken", origin: "history" },
    { at: 0, type: "phrase-spoken", origin: "saved-phrase" },
    { at: 0, type: "selection", method: "pointer" },
    { at: 0, type: "message-completed", selections: 1 },
    { at: 0, type: "message-completed", selections: 6 },
  ];
  expect(usage(records)).toEqual({
    messages: 2,
    selectionsPerMessage: 3.5,
    savedPhrases: 1,
    sources: [
      { source: "ON_DEVICE", count: 4, medianMs: 15, p95Ms: 30 },
      { source: "IN_CLOUD", count: 1, medianMs: 60, p95Ms: 60 },
      { source: "cloud-audio", count: 1, medianMs: 90, p95Ms: 90 },
      { source: "local-speech", count: 0, medianMs: null, p95Ms: null },
    ],
  });
  expect(usage([]).selectionsPerMessage).toBeNull();
  expect(latency(Array.from({ length: 100 }, (_, i) => i + 1))).toEqual({
    medianMs: 50.5,
    p95Ms: 95,
  });
});
