# T11 — Accessible keyboard

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T03, T07 | Build | `t11-keyboard` |

## Goal

The four-group keyboard for composing messages, entering shortcut codes and abbreviations, with local predictions.

## Read first

- `docs/SPEC.md` §5, §6 (codes), amendment A2

## Scope

`src/app/screens/Keyboard/**`, `src/communication/keyboard/**`.

## Requirements

1. Layout from spec §5, four rows, each a section for two-stage navigation:
   - Row 1: four predictions.
   - Row 2: four letter groups.
   - Row 3: Space, Delete, Numbers, Speak.
   - Row 4: Home, Phrases, Clear, More Suggestions.
2. Letter panels per A2:
   - Four-target layout (default for gaze and switch): group, then sub-panel of up to three letters plus Back; single-letter sub-panels (G, N) type immediately.
   - Full layout (option for pointer and head): group panel with up to seven letters plus Back.
   - After typing a letter, return to the main keyboard.
3. Numbers panel follows the same four-target rule (0–2, 3–5, 6–8, 9).
4. Composition text shown large; preserved when navigating away and back (in-memory app state).
5. Row 1 content:
   - Text matches `^q[0-9]{1,2}$`: show the matching shortcut phrase first ("q1 · I want to go to the washroom").
   - Single token of letters: initials matches from T07 `PhraseIndex.byInitials`.
   - Contains a space: next-word suggestions from T07 `NgramModel`.
   - Leave a clearly named hook point for AI candidates (T15 fills it).
6. Speak: speaks the composition (or the chosen prediction), records it in selected history, trains the n-gram model, emits `message-completed` with the number of selections used.
7. Selecting a prediction replaces the composition with the full sentence; it is not spoken until Speak is selected.

## Acceptance criteria

- [ ] Typing `iwgtb` through scanning works; selections counted correctly in four-target and full layouts.
- [ ] `q1` shows the washroom phrase; selecting it then Speak speaks it.
- [ ] Component tests for panel navigation, Back, numbers, prediction row modes.
- [ ] Every target reachable by switch scanning.

## Out of scope

AI abbreviation expansion (T15).
