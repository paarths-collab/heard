# T14 — Listening and transcription

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude | T10 | Build | `t14-listening` |

## Goal

A visible, consented listening session that captures one utterance at a time, transcribes it, detects whether it is addressed to the Communicator, and feeds the conversation store.

## Read first

- `docs/SPEC.md` §7, amendments A5, A11, A14
- `docs/spikes/RESULTS.md` (audio latency, local speech availability)

## Scope

`src/listening/**`, `src/app/services/ServicesProvider.tsx` (one-line registration), the `ListeningSlot` component file and the Listening action handler on Home.

## Requirements

1. Start and stop from the Home Listening tile. Microphone off by default. Visible recording indicator for the whole session.
2. Session limit from preferences (default 2 minutes, 1–30). Stop on limit, on Stop, on `pagehide`, and when the page becomes hidden.
3. Segmentation with Web Audio `AnalyserNode` level detection:
   - Measure the noise floor for about 1 second at start.
   - Utterance starts above threshold; ends after about 700 ms below threshold; maximum 12 seconds; discard clips under about 400 ms.
4. Record each utterance with `MediaRecorder` as `audio/webm;codecs=opus`.
5. Pause capture while `SpeechService.isSpeaking` (use `onSpeakingChange`), so the device never transcribes itself.
6. **Record Next Question** manual mode for noisy rooms: one tap or selection records exactly one utterance.
7. Transcription routes:
   - Local: Web Speech recognition with `processLocally: true`, only if available and verified on this device (per T02 results).
   - Cloud: `AIService.transcribe`, only with `consent.cloudAudio`.
   - Neither available: show "Transcription unavailable" with the reason.
8. Delete every audio blob after transcription, cancellation or error. Never persist audio.
9. Name detection: normalise transcript, match display name and aliases on word boundaries; names of 6+ characters allow edit distance 1; shorter names exact only.
10. Write each transcript to `ConversationStore` (keeps at most 3) with an `addressed` flag. Clear the store when the session ends.
11. `ListeningSlot`: status (off, calibrating, listening, recording, transcribing, error), latest question text, route badge (Local speech / Cloud audio).

## Acceptance criteria

- [ ] Unit tests for the segmenter state machine with synthetic level sequences, name matching, blob deletion, pause during speech.
- [ ] Spec test C manually in a real room: spoken question with the name is transcribed by Hydrogen and replies appear (note latency in PR).
- [ ] Microphone track stops when the session ends (verified in Chrome's tab indicator).

## Out of scope

Speaker identification (non-goal). Background recording (non-goal).
