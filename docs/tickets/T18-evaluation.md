# T18 — Evaluation runner and AI Dashboard

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T02, T10 | Build | `t18-evaluation` |

## Goal

Real, reproducible numbers for transparency and for the demo video: usage counters, latency, selections saved, and a Nano versus Hydrogen comparison on the fixed test set.

## Read first

- `docs/SPEC.md` §3 (AI Dashboard), §15, amendment A13
- `docs/eval/testset.json`

## Scope

`src/evaluation/**`, `src/app/screens/AIDashboard/**`.

## Requirements

1. Dashboard (from `EvaluationRepo` events, never prompt text):
   - Counts: device AI requests, cloud AI text requests, cloud audio transcriptions, saved-phrase responses.
   - Latency median and 95th percentile per source.
   - Selections per completed message.
   - Offline readiness checklist: local model status, offline-verified voice, service worker ready, phrases cached.
   - Current privacy mode.
2. Evaluation runner:
   - Choose route: on-device (`ONLY_ON_DEVICE`) or cloud (`ONLY_IN_CLOUD`). Cloud runs require cloud text consent.
   - Runs every test-set item sequentially; shows progress; can stop.
   - Abbreviation items: hit if target sentence in top 4 (normalised exact).
   - Reply items: hit if an acceptable reply in top 4 (normalised match); unmatched items can be marked acceptable or not by a human in the UI.
   - Records latency per item.
   - Selections comparison: T07 `selectionsToSpell(target)` versus selections via the best path (abbreviation keystrokes plus one pick, or one pick for a reply).
3. Results table, side-by-side summary for the two routes, export as JSON, stored locally.
4. Simple bar visuals are enough; no charting library required.

## Acceptance criteria

- [ ] Runner works against `FakeAIService` in tests and computes metrics correctly on a tiny fixture.
- [ ] Manual run in your Chrome produces real numbers for both routes (attach exported JSON to PR, no secrets).
- [ ] Spec test N passes.

## Out of scope

Cloud analytics. Sending results anywhere.
