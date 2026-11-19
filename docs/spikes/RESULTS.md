# T02 spike results

**Status: no measurements recorded yet.** The measurements must be run by a person in their own desktop Chrome with Chrome's built-in Gemini Nano enabled. The coding agent that built the spike page cannot run the on-device model, use a microphone, or switch networking off, so every number below is a placeholder that says "not run". Nothing in this file should be read as a passed check until the tables are filled in.

## How to run

1. Create `.env.local` from `.env.example` (never commit it). Set `VITE_APPCHECK_DEBUG=true`.
2. `npx vite --config spikes/vite.config.ts` and open `http://localhost:5174` in desktop Chrome.
3. Copy the App Check debug token that the SDK prints in the console into Firebase console, App Check, Manage debug tokens. Do not paste it anywhere in the repository.
4. Press **Prepare on-device model** (calls `initializeDeviceModel()` on click and shows progress).
5. Press **Run ONLY_ON_DEVICE**, then **Run ONLY_IN_CLOUD**. Download each results JSON and copy the summary into the tables below. Repeat with **Structured JSON output** unticked if structured output fails.
6. Offline: with the page loaded and the model ready, turn networking off (OS level, or DevTools Network: Offline), press **One ONLY_ON_DEVICE request**. Then reload while offline and note whether the page and a request still work (SPEC §10 steps 6 and 7).
7. Fallback: open the page in a Chrome profile without the on-device model and press **One PREFER_ON_DEVICE request**. The log shows `inferenceSource`.
8. Audio: press **Record and transcribe** 5 times, reading the shown question each time.
9. Press **Check SpeechRecognition.available()**.
10. Pick a voice marked `local`, turn networking off, press **Speak test phrase**.

Validate the test set at any time: `node spikes/validate-testset.mjs`.

## Environment

| Item | Value |
|---|---|
| Date | not run |
| OS / hardware | not run |
| Chrome version | not run |
| `LanguageModel.availability()` before / after prepare | not run |
| `initializeDeviceModel()` time (first download / already downloaded) | not run |
| Firebase JS SDK | 13.4.x (from package.json) |
| Cloud model | `gemini-4-hydrogen` (`VITE_CLOUD_MODEL`) |

## Text generation (20 reply items, 15 abbreviation items)

| Metric | On-device (`ONLY_ON_DEVICE`) | Cloud (`ONLY_IN_CLOUD`, `gemini-4-hydrogen`) |
|---|---|---|
| Reply hit rate (top 4, normalised match) | not run | not run |
| Abbreviation hit rate (top 4, normalised exact) | not run | not run |
| Latency median (ms) | not run | not run |
| Latency 95th percentile (ms) | not run | not run |
| Structured JSON output works (valid / total) | not run | not run |
| Responses wrapped in code fences | not run | not run |
| Errors | not run | not run |
| `inferenceSource` values seen | not run | not run |

Reply hit rate uses automatic normalised matching only. A13 also allows a human to mark a reply acceptable in the evaluation screen (T18); the automatic number is a lower bound.

### Raw outputs for failures

Not run. Paste the `items` entries with `hit: false`, `jsonOk: false` or `error` from the downloaded JSON here.

## Offline on-device request

| Step (SPEC §10) | Outcome |
|---|---|
| Local response while online | not run |
| Local response with networking off (page already loaded, model ready) | not run |
| Exact error, if any | not run |
| Reload while offline, then local response | not run |
| App Check effect (token refresh errors in console, request blocked or not) | not run |

## Fallback without on-device model

| Check | Outcome |
|---|---|
| `LanguageModel.availability()` in that profile | not run |
| `PREFER_ON_DEVICE` request succeeds | not run |
| `inferenceSource` reported | not run (expected `in_cloud`, the value of `InferenceSource.IN_CLOUD`) |

## Audio transcription (cloud only, separate instance per A5)

| Clip | Expected | Transcript | Latency (ms) | WER |
|---|---|---|---|---|
| 1 | Sam, would you like a cup of tea? | not run | not run | not run |
| 2 | Are you warm enough, or should I get you a blanket? | not run | not run | not run |
| 3 | Sam, what do you want for lunch today? | not run | not run | not run |
| 4 | Did you sleep well last night? | not run | not run | not run |
| 5 | Are you in any pain right now? | not run | not run | not run |

Median latency: not run. Mean WER: not run. Clip length: 5 s, `audio/webm` (Opus) from `MediaRecorder`.

## Local speech recognition

| Check | Result |
|---|---|
| `SpeechRecognition` / `webkitSpeechRecognition` present | not run |
| `SpeechRecognition.available` exists | not run |
| `available({ langs: ["en-US"], processLocally: true })` returns | not run |

## Voices

| Check | Result |
|---|---|
| `speechSynthesis.getVoices()` list with `localService` | not run (paste the list shown on the page) |
| Local voice spoken with networking off | not run |

## Free-tier limits

Not run. Record any HTTP 429 / `RESOURCE_EXHAUSTED` errors from the log, with the time and how many requests had been sent.

## Decision gates

None of the gates can be decided without the measurements. Until they are filled in, later tickets should follow the conservative default in the last column, which is safe whichever way the measurement goes.

| Gate | Threshold | Measured | Outcome | Default until measured |
|---|---|---|---|---|
| Abbreviation hit rate on-device | below about 30% means cloud-first abbreviation in Smart Hybrid | not run | **Not decided** | Build abbreviation routing so it can be switched to cloud-first in Smart Hybrid by config; keep Private mode on-device only. |
| On-device call offline | fails means remove offline AI claim from demo | not run | **Not decided** | Do not claim offline AI in the demo or docs. Offline essentials (phrases, codes, keyboard) are claimed regardless. |
| Structured output on-device | fails means parse numbered list and validate | not run | **Not decided** | Always run the tolerant parser in `spikes/scoring.ts` (`parseSuggestions`): JSON first, numbered list second, then validate. |
| Audio transcription latency | slower than about 3 s for a 5 s clip means implement the A14 fast path | not run | **Not decided** | Keep separate transcription and reply calls (works in all consent combinations); treat A14 as optional until measured. |
