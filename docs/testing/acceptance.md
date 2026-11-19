# Acceptance tests A–N (T23)

Sources: `docs/SPEC.md` §15 (tests A–M), amendment A13 (test N), §10 (offline AI and offline speech), [offline walkthrough](offline.md) and [privacy review](privacy-review.md).

**Human gate: open.** No test below has been run on the supported setup yet. This document is the checklist for the owner's desktop run. The coding agent ran only the automated checks listed in [Automated evidence](#automated-evidence). It could not use a camera, microphone, speakers, an on-device model, a live Firebase project, a phone or a disconnected network, and it did not launch desktop Chrome. Every physical, Firebase-project or user-browser step is marked **pending**. Nothing here claims a manual check passed.

## Status key

- **Pass:** run on the supported setup, result recorded, evidence attached.
- **Fail:** run, did not meet the test. Classify it (see below).
- **Partial:** some steps passed; state which.
- **Pending:** not yet run on the supported setup. Automated evidence alone never moves a test out of pending.

Failure classes (ticket requirement 3):

- **Blocks demo:** the primary success condition (spec §1) or the demo script cannot be shown. Fix first, then re-run the affected tests.
- **Blocks a claim:** the demo can go ahead, but the related claim is removed from the video and Devpost text.
- **Cosmetic:** visual or wording issue that does not change behaviour.

## Summary

| Test | Name | Automated evidence | Desktop result | Gate for |
| --- | --- | --- | --- | --- |
| A | Hands-free control | Unit and component tests pass | **Pending** | Claim C1 |
| B | Family management | Unit, component and emulator rules tests pass | **Pending** | Claim C2 |
| C | Listening (Hydrogen transcription) | Unit tests with a mocked AI service pass | **Pending** | Claim C3 |
| D | AI prediction | Unit and component tests with a mocked AI service pass | **Pending** | Claim C4 |
| E | User control (speak only selected) | Unit and component tests pass | **Pending** | Claim C5 |
| F | Abbreviation typing `iwgtb` | Component tests with a mocked AI service pass | **Pending** | Claim C6 |
| G | Local AI (Chrome's built-in Gemini Nano) | Mocked SDK tests only | **Pending** | Claims C7, C13 |
| H | Cloud AI (Hydrogen) | Mocked SDK tests only | **Pending** | Claim C8 |
| I | Hybrid routing and `inferenceSource` | Mocked SDK tests only | **Pending** | Claim C9 |
| J | Offline essentials with a verified local voice | Unit tests and production build pass | **Pending** | Claim C10 |
| K | Gaze tracking accuracy | Calibration logic tests pass | **Pending** | Claim C11 |
| L | Safety (no unselected speech) | Unit and component tests pass | **Pending** (manual spot check) | Claim C5 |
| M | Judge experience | Component tests pass | **Pending** | Claim C12 |
| N | Evaluation screen with real results | Runner and dashboard tests with a mocked AI service pass | **Pending** | Claim C14 (numbers) |

## Automated evidence

Run by the coding agent on 2026-11-20 against branch `t23-acceptance` at `be18a0a` (T22 merged), macOS, Node v24.22.3. No source changes were needed.

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed, no errors |
| `npm run lint` | Passed, zero warnings |
| `npm test` | **48 files passed, 2 skipped; 347 tests passed, 10 skipped.** The 10 skipped are the emulator tests, which skip without `FIRESTORE_EMULATOR_HOST` |
| `npx firebase emulators:exec --only firestore,auth --project demo-communication-assistant "npx vitest run tests/rules src/app/screens/Caregiver/subscriptions.emulator.test.ts"` | **2 files, 10 tests passed** (the 10 skipped above) |
| `npm run build` | Passed. Service worker generated with 26 precache entries. Warnings only: large chunks (`index` 1.16 MB, `webgazer` 1.27 MB) and two zod comment annotations Rollup drops |

These commands cover pure logic, React components in jsdom, simulated selection and media, the mocked Firebase AI SDK, and Firestore Security Rules on the local emulator. A combined run on `main` passed all 357 tests in 50 files with the emulator enabled.

A separate smoke test ran the production build in Chrome 157.0.8103.79. With DevTools offline, Home reloaded, a confirmed bundled phrase reached mock speech once, and the Keyboard composed a letter silently. The head calibration route loaded cached MediaPipe assets and entered calibration with a synthetic webcam. These results cover browser integration. The synchronized phrase, audible speech, real gestures, live models and Firebase project still need the desktop checks below.

## Test record template

Fill one block per test during the desktop run. Do not paste credentials, App Check debug tokens or real personal data. Use fictional phrases ("Sam").

```
Date / tester:
Build (git SHA) and URL (localhost preview, Hosting emulator or live Hosting):
Device, OS version, Chrome version (chrome://version):
Second device (B only): model, OS, browser version
Network state: online / DevTools offline / OS network off
Privacy mode and consents: Private | Smart Hybrid | Cloud Enhanced; cloud text on/off; cloud audio on/off
Input method: pointer dwell | head (gesture: mouth/brow/blink) | switch | gaze | external eye tracker
Steps followed: (numbered, note any deviation)
Result: pass | fail | partial
Failure class (if not pass): blocks demo | blocks a claim | cosmetic
Notes:
Screenshots / recordings: (file names, stored outside the repository unless fictional)
```

## Setup before the run

1. Dedicated desktop Chrome profile, version 139 or later, on the Communicator laptop with webcam, microphone and speakers. Record `chrome://version`.
2. A configured Firebase test project (Spark plan) with App Check registered. Firebase AI Logic enabled with `VITE_CLOUD_MODEL=gemini-4-hydrogen`. Use `.env.local`; never commit it. If you use `VITE_APPCHECK_DEBUG=true`, register the console token in Firebase and never paste it into the repository.
3. `npm ci`, `npm run build`, `npm run preview` (or the live Hosting URL after deploy). Sign in with Google as the profile owner and finish **Setup**.
4. For G, I and the offline AI steps: a second Chrome profile, or a second machine, where Chrome's built-in Gemini Nano is **not** available, for the fallback and judge tests.
5. A phone with a browser and a second Google account for the caregiver (B).
6. DevTools open on the Network panel for every AI test, to read request hosts. Filter on `firebasevertexai`.

## A. Hands-free control

Spec: select a phrase through actual head movement, an existing eye tracker, or switch input without manually clicking.

Automated evidence (passing):

- `src/accessibility/head/HeadControlAdapter.test.tsx`: "navigates section then tile with turns and confirms with the selection gesture"; "uses Back after the last tile to return to sections".
- `src/accessibility/head/gestures.test.ts`, `calibration.test.ts`, `HeadCalibration.test.tsx`: thresholds, 150 ms hold, hysteresis and selection gesture (A3).
- `src/accessibility/controller/SelectionController.test.ts`: dwell confirms once after 1500 ms; switch scanning cycles sections, targets and Back.
- `src/app/screens/Home/Home.test.tsx`: "scans sections then phrases with Space and Enter, respecting disabled history".

Desktop steps (pending):

1. **Settings → Access → Input method**: choose head control. Under **Head select gesture** choose **Mouth open**; keep the default 600 ms **Gesture hold time**. Run head calibration.
2. On Home, using only head turns, move to **Essentials**, then to a pinned phrase. Hands off the keyboard and mouse.
3. Open your mouth until the progress ring completes. Confirm the phrase is spoken once and the display matches.
4. Repeat with switch input. Wait for scanning to highlight the intended section or tile, then press Space or Enter. A USB switch can be mapped to either key.
5. Optional: an external eye tracker that drives the pointer, using pointer dwell.
6. Record the input method, number of attempts and any false selections.

Result: **pending**.

## B. Family management

Spec: create a phrase from a phone, synchronize it, and activate it from the communicator device.

Automated evidence (passing):

- `tests/rules/pairing.test.ts` (emulator, 10 tests with the subscription test): "pairs, edits a phrase and loses access immediately upon status revocation"; invite expiry, single use and phrase field checks.
- `src/app/screens/Caregiver/Caregiver.test.tsx`: "creates q5, warns about the fifth pin, and edits or clears its code"; "waits for a server snapshot without pending writes before displaying Saved".
- `src/firebase/pairing/invites.test.ts`, `OwnerPairing.test.tsx`, `src/app/screens/Pair/Pair.test.tsx`: token generation, link and fragment removal.

Desktop steps (pending):

1. On the Communicator, **Settings → Caregivers → Add caregiver**. Scan the QR code with the phone.
2. On the phone, sign in with the second Google account. Confirm the address bar no longer shows the `#…` fragment.
3. Create a distinctive Essentials phrase with code `q7` and pin it. Use **Up** in the caregiver dashboard to place it among the first four pinned phrases. Wait for **Saved**.
4. On the Communicator, confirm the phrase appears under **Essentials** without a reload. Activate it with a hands-free method from A. Confirm it is spoken.
5. Type `q7` as a shortcut code on the keyboard and confirm it resolves to the same phrase.
6. Revoke the caregiver. Confirm the next phone edit fails.
7. Record both devices and browser versions.

Result: **pending**.

## C. Listening

Spec: capture a real spoken question and transcribe it through Hydrogen with consent.

Automated evidence (passing, mocked microphone and AI):

- `src/listening/ListeningSession.test.ts`: "calibrates, records an utterance, transcribes it and feeds the conversation"; "uses cloud audio only with consent outside private mode"; "stops on Stop: closes the microphone, cancels audio and clears the conversation"; "stops at the session limit from preferences".
- `src/ai/FirebaseAIService.test.ts`: "uses a separate cloud-only instance; audio never reaches the hybrid model"; "does not create the audio model without cloud audio consent".

Desktop steps (pending):

1. Use a Chrome profile where on-device speech recognition is unavailable, as checked in T02. The app prefers local speech when available. In **Settings → Privacy and AI → Privacy**, choose Smart Hybrid or Cloud Enhanced and turn on **Cloud audio** after reading the consent text.
2. On Home, **Start listening**. Confirm the browser recording indicator and the app's indicator are visible.
3. A second person asks: "Sam, would you like a cup of tea?"
4. Confirm the transcript appears. In DevTools, confirm a request to `firebasevertexai.googleapis.com` and record its latency.
5. **Stop**. Confirm the browser recording indicator turns off.
6. Repeat with **Cloud audio** off and Private mode. Confirm no audio request is made.
7. Record transcript accuracy for each attempt.

Result: **pending**.

## D. AI prediction

Spec: generate candidate replies based on the question and selected personal history.

Automated evidence (passing, mocked AI):

- `src/app/screens/Home/replies/RepliesSlot.test.tsx`: "shows local choices immediately, keeps their badges on duplicates and speaks only the selected result"; "bounds personal context and renders at most four distinct suggestions".
- `src/ai/FirebaseAIService.test.ts`: "ranks candidates matching personal history first"; "builds the prompt within the spec §8 limits and never emits prompt text".

Desktop steps (pending):

1. Select a reply to an earlier question so local history has an entry (for example "Yes, please.").
2. After the question from C, wait for suggestions. Record up to four replies, their source badges and the time to first suggestion.
3. Confirm at least one reply fits the question and that an earlier selected reply ranks where expected.
4. Run once with on-device Nano (G) and once with cloud (H) if both are available.

Result: **pending**.

## E. User control

Spec: speak only the answer explicitly selected.

Automated evidence (passing):

- `RepliesSlot.test.tsx`: "…speaks only the selected result"; "cancels a dwell on a reply when its listening session is cleared".
- `src/app/screens/Home/Home.test.tsx`: "speaks a pinned phrase only after pointer dwell…".
- Privacy review item 4 lists every `speak` call site; each is behind a `SelectionController` activation.

Desktop steps (pending):

1. With suggestions shown (D), wait at least 10 seconds without selecting. Confirm silence.
2. Select one suggestion with a hands-free method. Confirm only that text is spoken, once.
3. Start a dwell on a second suggestion and look away before it completes. Confirm silence.

Result: **pending**.

## F. Abbreviation typing

Spec: enter `iwgtb` through accessible controls and receive valid expansions.

Automated evidence (passing, mocked AI):

- `src/app/screens/Keyboard/Keyboard.test.tsx`: "types iwgtb by switch with compact=%s in %i typing selections".
- `src/app/screens/Keyboard/abbreviation/Abbreviation.test.tsx`: debounce, abort, Predict paging, manual spelling fallback.
- `src/ai/FirebaseAIService.test.ts`: "drops expansions whose initials do not match".

Desktop steps (pending):

1. Open **Keyboard**. Using switch or head input only, enter `i w g t b` through the letter groups (A2 four-target layout in gaze or switch).
2. Pause or select **Predict**. Record the expansions, source badge and latency.
3. Confirm "I want to go to bed." (or an equivalent valid sentence) appears in the top four.
4. Select it, then **Speak**. Confirm only the chosen sentence is spoken.

Result: **pending**.

## G. Local AI

Spec: complete a real Firebase Nano text request on a supported desktop. Write "Chrome's built-in Gemini Nano" (A12).

Automated evidence (mocked SDK only, does not count toward G):

- `src/ai/FirebaseAIService.test.ts`: "initialises the on-device-only model with progress"; "Private mode never creates a cloud-capable model, even with consent (spec test 11)"; "reports unavailable without the Prompt API".

Desktop steps (pending):

1. Supported Chrome profile with Chrome's built-in Gemini Nano. Record `LanguageModel.availability()` before and after.
2. **Settings → Privacy and AI → On-device AI**: run the prepare-model action. Record download and initialization time.
3. In **Private** mode, ask a question (C, or type one) and generate replies. Confirm the **On-device** badge and that DevTools shows no `firebasevertexai` request.
4. Complete the [offline AI steps](offline.md#offline-ai-spec-10) and record all three outcomes. Offline AI may be claimed only if the disconnected reload step also passes.
5. Fill in [T02 spike results](../spikes/RESULTS.md).

Result: **pending**.

## H. Cloud AI

Spec: complete a real Hydrogen request.

Automated evidence (mocked SDK only):

- `src/ai/FirebaseAIService.test.ts`: "Cloud Enhanced uses ONLY_IN_CLOUD and requires cloud text consent".

Desktop steps (pending):

1. **Cloud Enhanced** with cloud text consent on.
2. Generate replies (D) or expansions (F). Confirm the **Cloud AI** badge and a `firebasevertexai.googleapis.com` request that succeeds with App Check.
3. Record latency and the model name (`gemini-4-hydrogen`).

Result: **pending**.

## I. Hybrid routing

Spec: demonstrate actual automatic local-to-cloud fallback with consent and inspect `inferenceSource`.

Automated evidence (mocked SDK only):

- `src/ai/FirebaseAIService.test.ts`: "Smart Hybrid with consent prefers the device and reports the actual source"; "Smart Hybrid without consent behaves as Private"; "does not label suggestions when the SDK omits the inference source".

Desktop steps (pending):

1. Smart Hybrid, cloud text consent on, on the profile **with** Nano. Generate. Expect `ON_DEVICE` badge, no cloud request.
2. Same settings on the profile **without** Nano. Generate. Expect `IN_CLOUD` badge and one cloud request.
3. Optional: in the profile with Nano, if Chrome lets you make the on-device model unavailable in that profile, do so and repeat step 1. Record how you did it.
4. Repeat step 2 with cloud text consent off. Expect no cloud request and the mode stays Smart Hybrid behaving as Private.
5. Record the badge and the AI Dashboard source for each attempt.

Result: **pending**.

## J. Offline essentials

Spec: disconnect networking, select a cached phrase, and speak it using a verified local voice.

Automated evidence (passing):

- `src/communication/speech/speech.test.ts`: "tests the exact local voice…"; "reports successful online playback without marking the voice offline-ready".
- `src/app/screens/PhraseLibrary/PhraseLibrary.test.tsx`: "can select a repository phrase when the browser reports offline".
- `src/app/pwa/updates.test.ts`, `src/app/screens/AIDashboard/Readiness.test.tsx`.
- `npm run build` generates `sw.js` with 26 precache entries.

Desktop steps (pending): follow [offline.md](offline.md) "Prepare the communicator online" and "Reload and speak offline" in full, with the OS network off (not only DevTools). Record the voice name, language, `localService`, input method and whether the phrase was heard. Report J separately from offline AI.

Result: **pending**.

## K. Gaze tracking

Spec: validate webcam eye-control accuracy before describing the feature as working.

Automated evidence (passing, logic only):

- `src/accessibility/gaze/GazeCalibration.test.tsx`: "trains on nine points, measures four different points, then allows controller dwell"; "keeps selection disabled after missing predictions and offers working fallback controls".
- `src/accessibility/gaze/geometry.test.ts`, `dwell.test.ts`.

Desktop steps (pending):

1. **Settings → Access → Input method**: choose webcam gaze. Run the nine-point calibration in normal room lighting.
2. Record the measured accuracy on the four validation points shown by the app.
3. On Home (four-target layout), attempt 10 selections of named tiles. Record hits, wrong tiles and timeouts.
4. Switch to head control. Confirm the camera indicator turns off and on again (WebGazer `end()`, A7).

Pass threshold: use the calibration check's configured threshold, which defaults to 80% of predictions in the correct quadrant. Record any wrong selections separately. If calibration fails, describe gaze as experimental or omit it.

Result: **pending**.

## L. Safety

Spec: tracking loss, transcription errors, or prediction failures never cause unselected speech.

Automated evidence (passing): see [privacy review, Spec tests](privacy-review.md#spec-tests). Includes `HeadControlAdapter.test.tsx` "never activates when the camera is covered mid-gesture", `ListeningSession.test.ts` "reports transcription errors and keeps listening" and "ignores a transcription that finishes after Stop", `RepliesSlot.test.tsx` "aborts superseded requests and discards late success…", `dwell.test.ts`.

Desktop steps (pending):

1. Head mode: start the selection gesture, cover the camera before the ring completes. Confirm silence.
2. Listening: mumble or speak over noise; confirm a bad transcript produces no speech.
3. Disconnect the network mid-generation in Cloud Enhanced; confirm an error state and silence.
4. Gaze mode: look away mid-dwell; confirm silence.

Result: **pending**. The automated evidence is strong for this test; the desktop spot check confirms it on hardware.

## M. Judge experience

Spec: a judge without a local model can use essential phrases and explicitly enable cloud suggestions.

Automated evidence (passing):

- `RepliesSlot.test.tsx`: the `model-unavailable` judge test (around line 210) shows the unavailable message, speaks **I need help.** with zero AI calls, opens the consent dialog with the exact text-sharing description, cancels without changing preferences, then confirms and switches to Smart Hybrid with `cloudText: true` and `cloudAudio` unchanged.
- `src/app/components/StatePanel.test.tsx`: exact message text.

Desktop steps (pending): in a fresh Chrome profile **without** Nano, follow [the judge walkthrough](../setup/judges.md) steps 1–5 against the live Hosting URL. Confirm the exact message "On-device AI isn't available in this browser. Saved communication still works.", that the phrase is heard, that cloud audio stays off, and that a **Cloud AI** badge appears after consent.

Result: **pending**.

## N. Evaluation screen

Spec (A13): the evaluation screen runs the set and shows real results. Numbers used in the video come from these runs.

Automated evidence (passing, mocked AI):

- `src/app/screens/AIDashboard/Dashboard.test.tsx`: "runs the same 35 items on each pinned route, reviews a reply, and exports the restored comparison"; "requires current cloud consent and stops before another request after revocation".
- `src/evaluation/evaluation.test.ts`: metrics, top-four limit, late results, source interruption.

Desktop steps (pending):

1. Open **Settings → Privacy and AI → AI Dashboard**. Run the 35 items (20 reply, 15 abbreviation) on the on-device route, then on the cloud route with cloud text consent enabled in Smart Hybrid or Cloud Enhanced.
2. Review unmatched replies by hand where appropriate.
3. Export the results JSON (keep it outside the repository unless it contains only the fictional test set).
4. Record: reply hit rate, abbreviation hit rate, median and 95th percentile latency, selections per message compared with letter-by-letter spelling, for each route. Note any interrupted run.

Result: **pending**. No evaluation numbers exist yet.

## Allowed claims

A claim may appear in the video or Devpost text only when every test in its **Requires** column is **Pass** in this document. Today every desktop result is pending, so **no claim is allowed yet**. Update the **Allowed** column after the desktop run; drop any claim whose test fails or stays pending.

| # | Claim (wording to use) | Requires | Allowed |
| --- | --- | --- | --- |
| C1 | Select a phrase hands-free with head movement or a switch, no clicking | A | No (pending) |
| C2 | Family members add and pin phrases from their phone; they appear on the communicator | B | No (pending) |
| C3 | With permission, a spoken question is transcribed by Gemini (`gemini-4-hydrogen`) | C, H | No (pending) |
| C4 | Suggested replies are based on the question and the user's own selected replies | D | No (pending) |
| C5 | The app never speaks an AI suggestion until the user selects it | E, L | No (pending) |
| C6 | Type initials such as `iwgtb` and get full-sentence expansions | F | No (pending) |
| C7 | Replies can be generated on-device with Chrome's built-in Gemini Nano | G | No (pending) |
| C8 | Cloud predictions use Gemini through Firebase AI Logic | H | No (pending) |
| C9 | Smart Hybrid tries on-device first and falls back to the cloud with consent, and shows which was used | I | No (pending) |
| C10 | Saved phrases still work and speak with no internet connection | J | No (pending) |
| C11 | Webcam eye control (only with the measured accuracy stated) | K | No (pending). Default: omit or call experimental |
| C12 | Without on-device AI, anyone can still use saved phrases and opt in to cloud suggestions | M | No (pending) |
| C13 | On-device AI keeps working offline, including after a reload | G plus offline AI steps 3 and 4 in [offline.md](offline.md) | No (pending) |
| C14 | Any accuracy, latency or selections-saved number | N (number copied from the exported run) | No (pending) |

Statements that rest on source review and automated tests (consent gate, Private mode never configures a cloud model, no audio or transcripts stored in the cloud) are documented in the [privacy review](privacy-review.md). They describe design, not a demonstrated run; phrase them as design properties, not as test results.

Never claim: medical-grade eye tracking, native mobile on-device AI, "Gemini Nano 4" (A12), or that third-party packages are GPL-relicensed.

## Failures and fixes

None recorded. No desktop run has happened. When a test fails, add a row:

| Test | Failure | Class | Fix (commit, referencing the test letter) | Re-run result |
| --- | --- | --- | --- | --- |
| — | — | — | — | — |
