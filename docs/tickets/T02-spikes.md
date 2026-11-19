# T02 — Spikes and evaluation test set

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude + you | T00 | Build | `t02-spikes` |

## Goal

Prove or disprove the risky assumptions before building on them, and produce the fixed test set used for evaluation and the demo numbers.

You must run the spike page in **your own desktop Chrome** with the on-device model enabled. The agent's built-in browser cannot run Gemini Nano.

## Read first

- `docs/SPEC.md` §9, §10, amendments A5, A6, A12, A13
- Firebase docs: hybrid web get started, configuration options, analyze audio

## Scope

`spikes/**` (standalone dev-only page, not shipped), `docs/spikes/**`, `docs/eval/testset.json`.

## Requirements

1. Spike page using Firebase AI Logic directly, with App Check debug provider. Model readiness button calls `initializeDeviceModel()` on click and shows progress.
2. Write `docs/eval/testset.json` per A13: 20 question items with acceptable replies, 15 abbreviation items with target sentences. Everyday caregiving and social topics, fictional only.
3. Draft prompts and a JSON response schema `{ "suggestions": string[] }` for replies and for abbreviation expansion. Save in `docs/spikes/prompts.md`.
4. Measure and record:
   - On-device (`ONLY_ON_DEVICE`): reply hit rate, abbreviation hit rate, latency median and 95th percentile, whether structured JSON output works.
   - Cloud (`ONLY_IN_CLOUD`, `gemini-4-hydrogen`): same metrics.
   - Offline: with the page already loaded and the model ready, turn off networking, run an on-device request. Record success or the exact error. Note any App Check effect.
   - Fallback: in a Chrome profile without the on-device model, confirm `PREFER_ON_DEVICE` routes to cloud and `inferenceSource` reports `IN_CLOUD`.
   - Audio: record 5 short questions as `audio/webm`, send to a cloud-only `gemini-4-hydrogen` instance, record transcript accuracy and latency.
   - Local speech recognition: does `SpeechRecognition.available({ langs: ["en-US"], processLocally: true })` exist and what does it return on your machine.
   - Voices: list `speechSynthesis.getVoices()` with `localService`; speak one local voice with networking off.
   - Free-tier limits hit during testing, if any.
5. Write `docs/spikes/RESULTS.md`: every number above, raw outputs for failures, and decisions.

## Decision gates (record the outcome in RESULTS.md)

- Abbreviation hit rate on-device below about 30%: abbreviation expansion becomes cloud-first in Smart Hybrid; device AI focuses on replies.
- On-device call fails offline: remove the offline AI claim from the demo; keep offline essentials.
- Structured output fails on-device: parse a numbered list instead and validate.
- Audio transcription slower than about 3 seconds for a 5-second clip: implement the A14 fast path.

## Acceptance criteria

- [ ] `docs/eval/testset.json` exists and validates against a small schema.
- [ ] `docs/spikes/RESULTS.md` contains measured numbers for every bullet in step 4, or says plainly which could not be run and why.
- [ ] Decision gates answered.
- [ ] No API keys or debug tokens committed.

## Out of scope

Production code in `src/`.
