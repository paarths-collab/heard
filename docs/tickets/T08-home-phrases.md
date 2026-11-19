# T08 — App shell, Home, Phrase Library

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T03, T05 | Build | `t08-home-phrases` |

## Goal

The main hands-free communication screens working with saved phrases and speech, no AI yet.

## Read first

- `docs/SPEC.md` §3 (Home structure, UI states), §6 (On selection), amendment A2
- `AGENTS.md` accessibility UI rules

## Scope

`src/app/screens/Home/**`, `src/app/screens/PhraseLibrary/**`, `src/app/components/**`, `src/app/layout/**`.

## Requirements

1. App layout: full-screen, high contrast, header with a **speaking display** (the phrase being spoken, shown large while speech plays), a `ListeningSlot` placeholder (filled by T14) and a source-badge area.
2. Home: three sections of four tiles, built with T03 helpers.
   - **Replies**: render `RepliesSlot` placeholder ("No question yet"). T13 fills it.
   - **Essentials**: first four pinned phrases by `displayOrder` from `usePhrases()`.
   - **Actions**: Keyboard, Phrase Library, Listening (placeholder action until T14), Settings.
3. Gaze mode (input method `gaze` with four-target layout): show only the active section as a large 2×2 grid, plus an accessible section selector.
4. Phrase Library: categories Essentials, Daily Needs, Social, Custom as sections. Phrases paged four per page with Next and Previous targets. Each tile speaks its phrase.
5. Selecting a phrase: show exact text, speak via `SpeechService`, record usage via `SelectedResponsesRepo` when history is enabled, emit `phrase-spoken` with origin `saved-phrase`. No AI call.
6. Speech controls on Home: Stop and Repeat last.
7. Shared `StatePanel` component for the seven UI states in spec §3 (ready, generating, result, model unavailable, network unavailable, permission required, error with retry).
8. Works entirely with fakes from `ServicesProvider` when real services are not merged.

## Acceptance criteria

- [ ] Pinned phrase selectable by pointer dwell and by switch scanning, and spoken.
- [ ] Gaze-mode layout shows four targets at a time.
- [ ] Component tests for Home and Phrase Library with fakes.
- [ ] Works offline with cached phrases (manual check after T06 merged; note in PR).

## Out of scope

AI replies (T13), listening (T14), keyboard (T11).
