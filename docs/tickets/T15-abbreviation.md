# T15 — Abbreviation expansion in the keyboard

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T10, T11 | Build | `t15-abbreviation` |

## Goal

Add AI sentence candidates to the keyboard's prediction row when the user types initials.

## Read first

- `docs/SPEC.md` §5 (Shortened-sentence expansion)
- `docs/spikes/RESULTS.md` decision gate on abbreviation quality

## Scope

`src/app/screens/Keyboard/abbreviation/**` and the AI hook point left by T11.

## Requirements

1. Trigger when the composition is a single token of 2 or more letters:
   - Local initials matches appear immediately (already done by T11).
   - AI request after 800 ms with no new input, or immediately on a **Predict** action.
2. Call `AIService.expandAbbreviation` with context (last question and recent utterances from `ConversationStore`, relevant phrases and history). Abort on every new keystroke.
3. Merge with T07 `mergeSuggestions`; AI candidates already filtered by initials in T10.
4. Row 1 shows four; **More Suggestions** pages to the next four.
5. Badges as in T13 (Device AI, Cloud AI, Saved phrase).
6. No valid candidate: show "No match. Add another letter or spell a word." Manual spelling always continues.
7. If T02 chose cloud-first abbreviation for Smart Hybrid, follow that.

## Acceptance criteria

- [ ] Spec test F: `iwgtb` typed through accessible controls returns "I want to go to bed." or another valid expansion; every shown candidate matches the initials.
- [ ] Component tests: debounce, abort on keystroke, paging, no-match message.

## Out of scope

Changing the keyboard layout.
