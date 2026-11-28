# T02 spike results

**Status: partial desktop run.** The on-device evaluation, offline request and reload checks, local voice playback callbacks, and local speech capability check ran in desktop Chrome on 20 November 2026. Cloud, fallback and microphone checks remain pending while App Check registration is open.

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
| Date | 20 November 2026 |
| OS / hardware | macOS 27.2.1, arm64 |
| Chrome version | 157.0.8103.79 |
| `LanguageModel.availability()` before / after prepare | `available` / `available` |
| `initializeDeviceModel()` time (first download / already downloaded) | 14 ms with the model already available |
| Firebase JS SDK | 13.4.x (from package.json) |
| Cloud model | `gemini-4-hydrogen` (`VITE_CLOUD_MODEL`) |

## Text generation (20 reply items, 15 abbreviation items)

| Metric | On-device (`ONLY_ON_DEVICE`) | Cloud (`ONLY_IN_CLOUD`, `gemini-4-hydrogen`) |
|---|---|---|
| Reply hit rate (top 4, normalised match) | 4/20 (20%) | not run |
| Abbreviation hit rate (top 4, normalised exact) | 3/15 (20%) | not run |
| Latency median (ms) | 3,575 | not run |
| Latency 95th percentile (ms) | 4,484 | not run |
| Structured JSON output works (valid / total) | 35/35 | not run |
| Responses wrapped in code fences | 0 | not run |
| Errors | 0 inference errors | not run |
| `inferenceSource` values seen | `on_device` | not run |

Reply hit rate uses automatic normalised matching only. A13 also allows a human to mark a reply acceptable in the evaluation screen (T18); the automatic number is a lower bound.

### Raw outputs for failures

The [Chrome Nano export](t02-nano-2026-11-20.json) contains the raw fixture output for all 35 items, including every miss. No cloud export exists yet.

## Offline on-device request

| Step (SPEC §10) | Outcome |
|---|---|
| Local response while online | Passed in 6,840 ms with `navigator.onLine=true` and `inferenceSource=on_device` |
| Local response with networking off (page already loaded, model ready) | Passed in 23,904 ms with Chrome DevTools set to Offline, `navigator.onLine=false`, and `inferenceSource=on_device` |
| Exact error, if any | No inference error on the loaded page. The offline navigation failed with `ERR_INTERNET_DISCONNECTED`. |
| Reload while offline, then local response | The dev-only spike page did not reload offline, so there was no post-reload inference attempt. The production app's service worker is a separate T23 check. |
| App Check effect (token refresh errors in console, request blocked or not) | Online on-device inference succeeded while the unregistered debug token exchange returned HTTP 403. On-device inference also succeeded in the loaded page with DevTools offline before the token was registered. |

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
| `SpeechRecognition` / `webkitSpeechRecognition` present | Both present |
| `SpeechRecognition.available` exists | Yes |
| `available({ langs: ["en-US"], processLocally: true })` returns | `downloadable` |

## Voices

| Check | Result |
|---|---|
| `speechSynthesis.getVoices()` list with `localService` | 180 local entries, including 41 English entries. Default local voice was Rishi (`en-IN`). English voices also included Samantha (`en-US`), Daniel (`en-GB`), Karen (`en-AU`), Moira (`en-IE`), and Tessa (`en-ZA`). |
| Local voice spoken with networking off | Rishi (`en-IN`, `localService=true`) reported speech start and end with `navigator.onLine=false`. Audible output still needs confirmation on the laptop. |

## Free-tier limits

Not run. Record any HTTP 429 / `RESOURCE_EXHAUSTED` errors from the log, with the time and how many requests had been sent.

## Decision gates

The desktop run resolves abbreviation routing and structured output. It shows offline inference in an already loaded page. The production offline reload and audio latency still need measurements.

| Gate | Threshold | Measured | Outcome | Default until measured |
|---|---|---|---|---|
| Abbreviation hit rate on-device | below about 30% means cloud-first abbreviation in Smart Hybrid | 3/15 (20%) | **Use cloud-first abbreviations in Smart Hybrid when cloud text consent is enabled.** | Private remains on-device only. The production default has not been changed in this spike. |
| On-device call offline | fails means remove offline AI claim from demo | Loaded page: 23,904 ms. Dev-only reload: `ERR_INTERNET_DISCONNECTED`. | **Loaded-page inference passed. Production reload remains open.** | Keep the offline AI demo claim pending until T23 verifies inference in the installed app after a reload. |
| Structured output on-device | fails means parse numbered list and validate | 35/35 valid JSON | **Keep the JSON response constraint.** | Keep tolerant parsing and validation for unexpected responses. |
| Audio transcription latency | slower than about 3 s for a 5 s clip means implement the A14 fast path | not run | **Not decided** | Keep separate transcription and reply calls (works in all consent combinations); treat A14 as optional until measured. |
