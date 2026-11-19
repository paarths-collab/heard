# T24 — Demo script and Devpost write-up

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude | T23 | Test | `t24-demo-devpost` |

## Goal

A three-minute video script and the Devpost project text, both limited to claims proven in T23.

## Read first

- `docs/testing/acceptance.md` (allowed claims)
- Exported evaluation results from T18
- Hackathon rules: video at most 3 minutes, on YouTube, English, shows the app working; judging on hybrid implementation, complete product, specific audience, non-obvious idea

## Scope

`docs/demo/script.md`, `docs/demo/devpost.md`, `docs/demo/shotlist.md`.

## Requirements

1. Script timeline (adjust to what passed):
   - 0:00–0:20 Problem and the person it serves (`[STORY_PLACEHOLDER]`), interface on screen.
   - 0:20–0:55 Spoken question, transcription, suggestions, hands-free selection, device speaks.
   - 0:55–1:25 Caregiver adds a phrase on a phone; it appears on the laptop; selected hands-free.
   - 1:25–1:55 Network off: cached phrase spoken; real on-device prediction with Device AI badge (only if T02 and T23 confirmed offline AI).
   - 1:55–2:25 Network on: Cloud AI badge; fallback demonstration in a profile without the on-device model.
   - 2:25–3:00 Measured results from T18 (hit rates, latency, selections saved), architecture with Firebase products.
2. Shot list with exact setup per shot (browser profile, network state, input method, privacy mode).
3. Devpost text: inspiration, what it does, how we built it (hybrid inference detail, Firebase products used), challenges, accomplishments, what we learned, what's next, built with.
4. Every number comes from the exported results; every capability maps to a passing test. No fabricated output.
5. Fictional demo data unless participants consented.

## Acceptance criteria

- [ ] Script reads in under 3 minutes aloud.
- [ ] Each claim in script and Devpost text cites its acceptance test or result file.

## Out of scope

Recording and uploading the video (you).
