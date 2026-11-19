# T16 — Setup wizard and Settings

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T05, T06, T09, T10 | Build | `t16-setup-settings` |

## Goal

First-run setup and a Settings screen covering identity, permissions, voice, input method, privacy and history.

## Read first

- `docs/SPEC.md` §3 (Setup, Settings), §9 (modes and consent), §10, amendments A3, A9, A11

## Scope

`src/app/screens/Setup/**`, `src/app/screens/Settings/**`, `src/app/screens/Calibrate/**` (route shell that renders the chosen adapter's calibration component from the registry).

## Requirements

1. Setup steps, each skippable except sign-in, operable by a helper with mouse or touch:
   1. Google sign-in (A9) and profile creation (T06).
   2. Display name and alternate names / spellings.
   3. Language (English only, shown for clarity).
   4. Camera test (preview, then stop camera).
   5. Microphone test (level meter, then stop), optional.
   6. Audio output test: choose voice, speak sample, **Check offline voice** with instructions to disconnect networking first (T05 `verifyOfflineVoice`).
   7. Input method: pointer, switch, head, gaze; launch calibration via `/calibrate/:method` if the adapter has one.
   8. On-device AI: show status; **Prepare on-device AI** button calls `initializeLocalModel` with progress.
   9. Privacy: mode (Private default) and two separate consents (cloud text, cloud audio) with plain explanations of what is sent.
2. Settings screen: all of the above editable, plus dwell time, scan interval, head select gesture (mouth open, brow raise, long blink, neutral dwell) and hold time, gaze four-target layout, listening session length, history on or off, **Delete history** (T04 `clearHistory`) with confirmation, caregivers (T09 `AddCaregiver` and `CaregiverList`).
3. Settings itself is reachable and operable hands-free with the active input method (large targets, sections).
4. Changing privacy mode never happens automatically; only by explicit user action here or via the T13 consent dialog.

## Acceptance criteria

- [ ] Fresh profile completes setup with every optional step skipped; essentials still work.
- [ ] Private mode shows both cloud consents off by default.
- [ ] Component tests for consent toggles and history deletion confirmation.

## Out of scope

Calibration logic itself (T19, T20).
