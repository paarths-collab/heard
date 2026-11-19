# T23 — Acceptance pass, tests A–N

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude + you | T12, T13, T15, T16, T18, T19, T21, T22 | Test | `t23-acceptance` |

## Goal

Run every acceptance test on the real supported setup, record honest results, and fix what blocks the demo.

## Read first

- `docs/SPEC.md` §15 tests A–M and amendment A13 test N
- `docs/testing/offline.md`, `docs/testing/privacy-review.md`

## Scope

`docs/testing/acceptance.md`; bug-fix commits referencing the failing test.

## Requirements

1. For each test A–N: steps followed, device and browser version, network state, input method, result (pass, fail, partial), notes and screenshots.
2. You perform the physical steps (speaking, head movement, phone as caregiver, disconnecting network). The agent drives the checklist, reads logs and fixes bugs.
3. Classify failures: blocks demo, blocks a claim (drop the claim), or cosmetic.
4. Fix demo-blocking failures first; re-run the affected tests.
5. Produce the final list of claims the video and Devpost text may make, each tied to a passing test.

## Acceptance criteria

- [ ] `docs/testing/acceptance.md` complete for A–N.
- [ ] Every claim allowed in the demo maps to a passing test.

## Out of scope

New features.
