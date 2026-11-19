# T04 — Local storage (IndexedDB)

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T01 | Build | `t04-local-storage` |

## Goal

Private on-device storage for preferences, selected-reply history, the next-word model and evaluation counters.

## Read first

- `docs/SPEC.md` §8 (Memory), §11 (Local IndexedDB), amendment A10
- `src/contracts/storage.ts`, `src/contracts/events.ts`

## Scope

`src/storage/**`, `src/app/services/ServicesProvider.tsx` (one-line registration).

## Requirements

1. One `idb` database, version 1, stores:
   - `localPreferences` — single record matching `LocalPreferences`, with defaults (Private mode, both consents off, pointer input, dwell 1500 ms, scan 1500 ms, mouth-open select gesture, listening 2 minutes, history on).
   - `selectedResponses` — keyed by normalised text: `text`, `count`, `lastUsedAt`, optional `keywords`.
   - `ngramModel` — one serialised blob written by the next-word engine (T07 provides serialise and deserialise).
   - `localEvaluation` — append-only event records from the `EventBus`, capped at 5,000 (drop oldest). Never store prompt text or transcripts.
   - **No** `offlinePhraseCache` (A10: phrases come from Firestore's cache).
2. Implement `PreferencesRepo`, `SelectedResponsesRepo`, `EvaluationRepo` from the contracts.
   - `SelectedResponsesRepo.topRelevant(question, n)`: keyword overlap with the question, then count and recency. Keep it simple; T07 owns the fancier ranking.
3. `clearHistory()` removes `selectedResponses` and `ngramModel`. `clearAll()` resets everything.
4. Subscribe the evaluation repo to the event bus.
5. Handle IndexedDB unavailable (private window): fall back to in-memory with a visible warning flag.

## Acceptance criteria

- [ ] Unit tests with `fake-indexeddb` for every repo method, the cap, clear functions and the fallback.
- [ ] Preferences survive a page reload (manual check noted in PR).

## Out of scope

Firestore. Ranking algorithms beyond the simple one above.
