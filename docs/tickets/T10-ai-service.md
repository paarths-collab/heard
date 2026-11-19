# T10 — AI service: hybrid inference, privacy modes, consent

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude | T01, T02, T06, T07 | Build | `t10-ai-service` |

## Goal

The only module that talks to Firebase AI Logic. Implements the three privacy modes, consent gating, structured output, validation, ranking and real `inferenceSource` reporting.

## Read first

- `docs/SPEC.md` §8, §9, amendments A5, A6, A12, A14
- `docs/spikes/RESULTS.md` and `docs/spikes/prompts.md` (from T02) — follow its decision gates
- Firebase docs: hybrid web get started and configuration options

## Scope

`src/ai/**`, `src/app/services/ServicesProvider.tsx` (one-line registration).

## Requirements

1. `getAI(firebaseApp, { backend: new GoogleAIBackend() })` after the App Check promise from T06 resolves.
2. Text model per mode:
   - Private: `InferenceMode.ONLY_ON_DEVICE`.
   - Smart Hybrid: `PREFER_ON_DEVICE`, only when `consent.cloudText` is true; otherwise behave as Private.
   - Cloud Enhanced: `ONLY_IN_CLOUD`, requires `consent.cloudText`.
   - `inCloudParams.model` from `VITE_CLOUD_MODEL` (default `gemini-4-hydrogen`).
   - `onDeviceParams.createOptions` with English text expected inputs and outputs.
3. Single consent gate `assertAllowed(task, mode, consent)` used by every call. Private mode must never construct a cloud-capable request.
4. Local model lifecycle: `status()`, `initializeLocalModel(onProgress)` (must be triggered from a user gesture).
5. `generateReplies(ctx, signal)`:
   - Context limits from spec §8 (question, at most 3 recent utterances, 5 phrases, 3 selected history items), chosen with T07 `relevantForPrompt`.
   - Structured output with schema `{ suggestions: string[] }` (or the T02 fallback format).
   - Validate with T07 `validateSuggestions`; one retry on invalid output, then `AIError("invalid-output")`.
   - Return `AIResult` with `inferenceSource` read from the actual response, and measured latency.
6. `expandAbbreviation(abbr, ctx, signal)`: same pipeline, then drop any candidate failing T07 `matchesInitials`.
7. `transcribe(blob, signal)` (A5): separate cloud-only model instance, created only when `consent.cloudAudio` is true, inline base64 audio, verbatim transcription prompt.
8. Optional A14 fast path behind a flag, only when both consents are on.
9. Abort stale requests through `AbortSignal`. Map SDK and network errors to `AIErrorKind`.
10. Emit `ai-request` and `audio-transcription` events with source and latency, never prompt text.
11. Prompts in `src/ai/prompts.ts`: replies in first person, at most 12 words, no medical advice, varied (yes, no, other).

## Acceptance criteria

- [ ] Unit tests with the SDK mocked: correct mode per privacy setting and consent; Private never creates a cloud request (spec test 11); audio never goes to the hybrid model; abort works; invalid output retried once.
- [ ] Manual in your Chrome: real `ON_DEVICE` reply, real `IN_CLOUD` reply, real transcription. Record outcomes in PR.
- [ ] No Firebase AI import anywhere outside `src/ai/` (add a lint rule).

## Out of scope

UI (T13, T15). Microphone capture (T14).
