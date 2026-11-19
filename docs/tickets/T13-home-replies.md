# T13 — AI replies on Home, cloud banner, source badges

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T08, T10 | Build | `t13-home-replies` |

## Goal

Show up to four personalised reply suggestions for the latest question, labelled by their real source, and let a judge without a local model opt into cloud predictions.

## Read first

- `docs/SPEC.md` §8, §9 (Judge-accessible cloud mode, Tracking inference), safety rule in §1
- `src/contracts/ai.ts`, `src/contracts/conversation.ts`

## Scope

`src/app/screens/Home/replies/**`, `src/app/components/SourceBadge/**`, `src/app/components/CloudConsentDialog/**`.

## Requirements

1. Fill `RepliesSlot` from T08.
2. When `ConversationStore` receives an addressed question, or the user selects **Reply to last question**:
   - Immediately show saved-phrase and history candidates (origin `saved-phrase` / `history`).
   - Call `AIService.generateReplies` with a fresh `AbortSignal`; cancel the previous request.
   - Merge with T07 `mergeSuggestions`, at most four. Fewer than four valid: show what exists plus **More options**. Never invent filler.
3. Each tile shows a `SourceBadge`: Device AI (`ON_DEVICE`), Cloud AI (`IN_CLOUD`), Saved phrase. Small latency text for AI tiles. Badge comes only from the actual result.
4. Selecting a tile speaks it via `SpeechService`, records it in selected history, emits `phrase-spoken`. Nothing is spoken without a confirmed selection.
5. Stable layout: if a dwell is in progress when new results arrive, hold the update until the dwell ends or is cancelled.
6. States via `StatePanel`: generating, model unavailable, network unavailable, consent required, error with retry.
7. Model unavailable banner text: "On-device AI isn't available in this browser. Saved communication still works." with one action **Allow Cloud AI Predictions**.
8. `CloudConsentDialog`: explains which text may be sent (the question, up to three recent utterances, up to five relevant phrases, up to three past replies). Confirm sets mode Smart Hybrid and `consent.cloudText = true`. Never enables cloud audio.

## Acceptance criteria

- [ ] Component tests with `FakeAIService`: badges match source, stale requests aborted, no speech without confirm, held update during dwell, consent dialog changes only text consent.
- [ ] Spec tests D, E, M pass manually (note in PR).

## Out of scope

Microphone and transcription (T14).
