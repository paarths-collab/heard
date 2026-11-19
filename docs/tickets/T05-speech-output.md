# T05 — Speech output

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T01 | Build | `t05-speech-output` |

## Goal

Reliable text-to-speech with offline voice verification, used by every "speak" action.

## Read first

- `docs/SPEC.md` §10 (Offline speech test), v1.2 safety rule in §1
- `src/contracts/speech.ts`

## Scope

`src/communication/speech/**`, `src/app/services/ServicesProvider.tsx` (one-line registration).

## Requirements

1. Implement `SpeechService` with the Web Speech API (`speechSynthesis`).
2. `voices()`: English voices, `localService` voices first. Handle Chrome loading voices asynchronously (`voiceschanged`).
3. `speak(text)`: resolves when speech ends, rejects on error. Split long text by sentence so Chrome does not cut off long utterances. Calling `speak` while speaking stops the current utterance first.
4. `stop()`, `repeatLast()`, `isSpeaking`, `onSpeakingChange(listener)` (listening uses this to pause the microphone).
5. `verifyOfflineVoice(voice)`: speaks a test phrase and resolves true only if playback starts and ends without error. The caller stores the result; the UI must tell the user to disconnect networking first for a real check.
6. Rate, pitch, volume settings with sensible defaults.
7. Emits `phrase-spoken` events only when given an origin by the caller.
8. Never called automatically by AI code; the service has no knowledge of AI.

## Acceptance criteria

- [ ] Unit tests with a mocked `speechSynthesis`: speak resolves on end, stop cancels, repeat replays last text, speaking-change events fire.
- [ ] Manual check in Chrome: a local voice speaks with networking off (state result in PR).

## Out of scope

Settings UI (T16). Voice cloning (non-goal).
