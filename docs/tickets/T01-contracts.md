# T01 — Shared contracts and fakes

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude | T00 | Build | `t01-contracts` |

## Goal

Freeze the TypeScript interfaces every module talks through, plus fake implementations, so Codex can build screens and services in parallel before the real AI, speech and Firebase pieces exist.

## Read first

- `docs/SPEC.md` amendments, §3, §4, §6, §7, §8, §9, §11
- `docs/tickets/README.md` (who consumes what)

## Scope

`src/contracts/**` and `src/app/services/ServicesProvider.tsx` only.

## Requirements

Create these files with types, JSDoc on every exported member, and no runtime dependencies beyond React types.

1. `phrase.ts` — `Phrase { id; code?: string; text; category: "essentials" | "daily" | "social" | "custom"; pinned; displayOrder; updatedAt; updatedBy? }`, `PHRASE_CODE_PATTERN = /^q[0-9]{1,2}$/`, `PhraseRepo` (subscribe, create, update, remove, renameCode, reorder).
2. `selection.ts` — `InputMethod = "pointer" | "head" | "gaze" | "switch"`, `SelectableTarget`, `Section`, `SelectionController` (register/unregister section and target, focus, moveFocus next/prev, enter/exit section, `beginDwell`, `cancelDwell`, `confirm(method)`, cooldown, subscribe to state including dwell progress 0–1), `InputAdapter` (id, label, `start(controller)`, `stop()`, status `idle | calibrating | tracking | lost | error`, optional calibration component).
3. `ai.ts` — `PrivacyMode = "private" | "smartHybrid" | "cloudEnhanced"`, `Consent { cloudText; cloudAudio }`, `InferenceSource = "ON_DEVICE" | "IN_CLOUD"`, `SuggestionOrigin = "device-ai" | "cloud-ai" | "saved-phrase" | "history"`, `Suggestion { text; origin; latencyMs? }`, `ReplyContext` (question, recentUtterances ≤ 3, phrases ≤ 5, selectedHistory ≤ 3, language `"en"`), `AIResult { suggestions: string[]; inferenceSource; latencyMs }`, `TranscriptResult { text; route: "local-speech" | "cloud-audio"; latencyMs }`, `LocalModelStatus`, `AIErrorKind = "model-unavailable" | "network" | "consent-required" | "invalid-output" | "aborted" | "unknown"`, class `AIError`, interface `AIService` (status, initializeLocalModel(onProgress), generateReplies(ctx, signal), expandAbbreviation(abbr, ctx, signal), transcribe(audio Blob, signal)).
4. `speech.ts` — `SpeechService` (voices, speak → Promise resolving at end, stop, repeatLast, isSpeaking, onSpeakingChange, verifyOfflineVoice).
5. `storage.ts` — `LocalPreferences` (privacy mode, consent, voice, input method, dwell ms, scan interval ms, head select gesture `"mouthOpen" | "browRaise" | "longBlink" | "neutralDwell"`, gaze four-target layout, listening session minutes, history enabled, display name, name aliases, profileId), `PreferencesRepo`, `SelectedResponsesRepo` (record, topRelevant(question, n), clear), `EvaluationRepo`.
6. `conversation.ts` — `ConversationStore` (lastQuestion, recent ≤ 3, addUtterance(text, addressed), clear, subscribe).
7. `events.ts` — `AppEvent` union: `ai-request` (task, source, latencyMs, ok), `audio-transcription` (route, latencyMs, ok), `phrase-spoken` (origin), `selection` (method), `message-completed` (selections). `EventBus` (emit, subscribe).
8. `index.ts` barrel.
9. `fakes/` — `FakeAIService` (canned suggestions, configurable delay, configurable failure, alternates `ON_DEVICE`/`IN_CLOUD`), `FakeSpeechService` (logs text), `InMemoryPhraseRepo` seeded with q1–q4 from spec §6, `InMemoryPreferencesRepo`, `InMemoryConversationStore`, `SimpleEventBus`.
10. `ServicesProvider.tsx` — context exposing every service, defaulting to fakes, with a `useServices()` hook. Later tickets swap in real implementations with one-line edits.

## Acceptance criteria

- [ ] All checks pass; fakes have unit tests.
- [ ] No module outside `src/contracts` needs to define its own copy of these types.
- [ ] A screen can render with `ServicesProvider` alone and no Firebase config.

## Out of scope

Real implementations of any service.
