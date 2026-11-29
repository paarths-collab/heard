# Security and privacy review (T21)

Reviewed on 2026-11-20 against `main` at `5ceb823` (T16 merged), on branch `t21-privacy-review`. Sources: `docs/SPEC.md` §1, §7, §9, §11, §13, §16 and amendments A1, A5, A7, and the product safety rules in `AGENTS.md`.

This was a source review plus automated tests. Nothing here was checked on a real device, camera, microphone, on-device model or live Firebase project. Items that need that are listed under [Manual checks still needed](#manual-checks-still-needed).

Status key:

- **Pass:** the code and tests meet the requirement.
- **Fixed:** this review changed code to meet it.
- **Open:** not met or not verifiable from source; a follow-up is listed.

## Summary

| # | Item | Status |
| --- | --- | --- |
| 1 | Consent gate on every Firebase AI call; Private never reaches the cloud | Pass |
| 2 | Audio only with cloud audio consent; blobs dropped on every path; nothing persisted | Pass (manual check of real recording still needed) |
| 3 | No transcripts, audio, video or prompts in Firestore, logs, evaluation store or analytics | Pass |
| 4 | AI output spoken only after a confirmed selection | Pass |
| 5 | Security Rules for every collection; denied cases tested | Pass (emulator tests do not run in CI: open follow-up) |
| 6 | Pairing tokens: randomness, length, expiry, single use, fragment removed | Pass |
| 7 | No secrets, debug tokens or real personal data in the repository or history | Pass |
| 8 | App Check initialised before Firebase AI and Firestore | Pass (production debug flag: open follow-up) |
| 9 | Microphone and camera released on stop, page hide and mode switch | Fixed (head camera on page hide). WebGazer pauses on hide, as A7 specifies |
| 10 | Licences listed; no unexpected network calls from third-party code | Open (MediaPipe usage logging; DevTools session not run) |
| — | Spec test 11: Private never sends | Pass |
| — | Spec test L: no unselected speech | Pass |

## 1. Consent gate and Private mode: pass

- Only `src/ai/` imports `firebase/ai`. `src/ai/boundary.test.ts` scans every source file and fails on any other static or dynamic import of `firebase/ai` or `@firebase/ai`. A grep found no other caller. The one exception is the dev-only spike page `spikes/main.ts`, which is outside `src/`, excluded from `tsconfig.json`, and not part of the app build (`vite.config.ts` builds only `index.html`).
- `src/ai/policy.ts` `assertAllowed()` is the single gate. Private mode returns `InferenceMode.ONLY_ON_DEVICE` for text and throws `consent-required` for transcription and the fast path. Smart Hybrid without cloud text consent also returns `ONLY_ON_DEVICE`. Cloud Enhanced without consent throws.
- `src/ai/FirebaseAIService.ts`:
  - `generate()` calls the gate on every attempt, including the retry. It reads preferences again after building the model and aborts if the mode changed.
  - `textModel()` gives an `ONLY_ON_DEVICE` model no `inCloudParams`, so a Private request has no cloud model configured.
  - `audioRequest()` checks the gate before and after reading the blob. It creates the separate `ONLY_IN_CLOUD` audio model (A5) only after consent passes.
  - `initializeLocalModel()` uses only the `ONLY_ON_DEVICE` model.
- A local model failure never changes the mode. Only `CloudConsentDialog` (switches to Smart Hybrid and sets `cloudText` only, never `cloudAudio`) and Settings › Privacy change it. Choosing Private in Settings clears both consents.
- Tests in `src/ai/FirebaseAIService.test.ts`:
  - "Private mode never creates a cloud-capable model, even with consent (spec test 11)"
  - "Smart Hybrid without consent behaves as Private"
  - "does not retry in the cloud after consent is withdrawn"
  - "does not create the audio model without cloud audio consent"
  - "checks consent again before creating the audio model"
  - "uses a separate cloud-only instance; audio never reaches the hybrid model"
  - "keeps the A14 fast path off unless enabled and both consents are on"
- Defence in depth: `ListeningSession.chooseRoute()` refuses the cloud route in Private mode or without audio consent. If the mode changes mid-session, `AIService.transcribe` still rejects through the gate.

## 2. Audio: pass

- Cloud audio needs `privacyMode !== "private"` and `consent.cloudAudio`. This is enforced in `chooseRoute()` (`src/listening/ListeningSession.ts`) and again in `assertAllowed()`.
- `CloudCapture` (`src/listening/audio.ts`) holds chunks in memory only:
  - `finish()` clears `chunks` before the request and drops the blob reference in `finally`.
  - `cancel()` clears chunks and detaches `ondataavailable`, so late chunks are dropped.
  - `ListeningSession.stop()` cancels the capture, aborts the transcription and closes the microphone.
  - The `discard` segment event cancels the capture.
- Nothing writes audio to IndexedDB, Firestore, Cache Storage or `localStorage`. The service worker has `runtimeCaching: []` (`vite.config.ts`), so API responses are not cached.
- Local speech uses `processLocally = true`. It is chosen only when `SpeechRecognition.available({ processLocally: true })` returns `"available"`, so Chrome's server-based recognition is never used.
- Tests in `src/listening/audio.test.ts` and `ListeningSession.test.ts` cover buffer clearing, cancellation, the route choice and pausing while the device speaks.
- Garbage collection of blob memory cannot be observed from tests. See the manual checks.

## 3. No private content stored or logged: pass

- **Firestore** writes are `profiles/{uid}`, `phrases`, `invites`, `caregivers` and `alerts/help` (`src/firebase/profile.ts`, `phrases.ts`, `pairing/invites.ts`, `alerts.ts`, `src/app/screens/Settings/Identity.tsx`). None carries transcripts, prompts, audio or frames. Rules (`firestore.rules`) restrict each document to an explicit key list. The help alert (T31) holds only `status`, `raisedAt` and, after a caregiver responds, `acknowledgedBy` and `acknowledgedAt`; never the phrase text.
- **Voice navigation** (T31): `src/app/voice/VoiceCommand.tsx` uses Web Speech recognition with `processLocally: true` only; if the on-device pack is missing it asks for setup and sends nothing. Transcripts are used to pick a page and then dropped.
- **Guest sessions** (T31): a guest's settings (privacy mode and cloud permissions, input method, voice, timing), confirmed notes and style, and chosen replies now survive a reload of the same tab, in `sessionStorage` (`src/storage/guest.ts`). The browser clears it when the tab closes, and signing in clears it, so a later signed-out visit starts fresh. Names, drafts and calibrations are never kept; everything read back is validated.
- **Context memory** (T31): `src/communication/memory/` compresses the on-device full memory (chosen replies and confirmed notes) into a short rule-built summary after each use. It is kept in memory only, sent with reply prompts to on-device AI, and to cloud-capable requests only with personalization sharing plus cloud-text consent. Never stored in Firestore.
- **Iris eye tracking** (T31): `src/accessibility/gaze/irisTracker.ts` reads face landmarks from the existing on-device Face Landmarker. Only numeric iris and head positions are kept, in memory, for the calibration fit; camera frames and the fitted model are never stored or sent.
- **On-device memory matching** (T31): `src/communication/predict/semantic.ts` compares the question with saved phrases, chosen replies and confirmed notes by meaning, using Transformers.js and `all-MiniLM-L6-v2` in the browser. Vectors stay in memory on the device and are never stored or sent. The only network use is downloading the model from `huggingface.co` once (then cached by the browser); the ONNX runtime is served from this site. If the model is missing or still loading, keyword matching is used.
- **Time of day** (T31): reply prompts include only the part of the day (morning, afternoon, evening or night), never the clock time or date, so routines can match. Cloud prompts include it only under the existing cloud-text consent.
- **Conversation transcripts** live only in `InMemoryConversationStore` (`src/app/services/ServicesProvider.tsx`). Stopping the session clears them.
- **Evaluation store**: `AppEvent` (`src/contracts/events.ts`) carries only task, source, latency, ok, route, origin, method and counts. It has no text fields. `subscribeEvaluation()` appends these to IndexedDB `localEvaluation`. `toAIError()` messages contain only the SDK error code, never prompt text. A test checks that prompt text is never emitted.
- **Local history**: `selectedResponses` keeps selected reply text and keywords from the question, in IndexedDB on the device only. This is allowed by §11 ("optional approved context keywords") and follows the Settings history toggle. It is never synced.
- **Logs**: there are three `console.warn`/`console.error` calls (`src/app/pwa/updates.ts`, `src/storage/index.ts`, `src/accessibility/controller/useSelectionInput.ts`). None logs user content.
- **Analytics**: none. `firebase/analytics` is not imported. The `googletagmanager.com` string in the bundle is part of the Firebase SDK's trusted-types allowlist and is never loaded.
- **WebGazer**: `saveDataAcrossSessions(false)` is the default (`gazeSaveAcrossSessions: false`), and `clearData()` runs when it is off. The gaze listener passes on only coordinates (`src/accessibility/gaze/tracker.ts`).

## 4. Speech only after a confirmed selection: pass

Every `speak` call site outside tests:

| Call site | Trigger | Verdict |
| --- | --- | --- |
| `src/app/screens/Home/replies/RepliesSlot.tsx:79` `speak(reply)` | `onActivate` of a `SelectableTile`, registered with `SelectionController` through `useSelectable` | Selection only |
| `src/app/layout/phrasePlayback.ts:33` | `select()` from saved-phrase tiles; `repeatLast` from the Repeat tile | Selection only; saved phrases, not AI |
| `src/communication/keyboard/session.ts:32` | Keyboard **Speak** tile (`src/app/screens/Keyboard/index.tsx:128`). AI expansions only fill the draft | Selection only |
| `src/app/screens/Settings/DeviceTests.tsx:218` | "Speak sample" Settings action, fixed text | Selection only, not AI |
| `src/communication/speech/index.ts` | `SpeechService` implementation | Not a trigger |

No `useEffect`, promise callback or generation-complete handler calls `speak`. The reply row freezes its tiles and handlers during a dwell. Clearing the conversation cancels any reply dwell.

## 5. Security Rules: pass

Walkthrough of `firestore.rules`. Every path not listed is denied by default.

| Path | Read | Write | Notes |
| --- | --- | --- | --- |
| `profiles/{id}` | owner (`uid == id`) or active caregiver; `list` only own | owner only; key allowlist; `createdAt` fixed | |
| `…/caregivers/{uid}` | owner; the caregiver itself; collection-group `list` limited to `caregiverUid == auth.uid` | create: only with an unexpired, unused invite whose same batch sets `usedBy` to the caller (`getAfter`); update: owner, `status` only; delete: owner | Owner cannot claim own invite |
| `…/invites/{token}` | owner only | create: owner, 43-char base64url ID, `expiresAt ≤ now + 10 min`; update: non-owner, once, only `usedBy`/`usedAt`, caregiver doc must be created in the same batch; delete: owner | |
| `…/phrases/{id}` | owner or `status == "active"` caregiver | same, with field allowlist, ID/code match (A8), 1–200 chars, `updatedBy == auth.uid`, server time | Revocation takes effect on the next write |

Emulator run during this review:

```
npx firebase emulators:exec --only firestore,auth --project demo-communication-assistant \
  "npx vitest run tests/rules src/app/screens/Caregiver/subscriptions.emulator.test.ts"
Test Files  2 passed (2)
Tests  10 passed (10)
```

Denied cases covered in `tests/rules/pairing.test.ts`:

- expired, cancelled and nonexistent invites
- a second claimant
- deleting an invite to reopen it
- mismatched claim batches
- invite lifetime and extra fields
- phrase ID, field, timestamp and author checks for every writer
- access after revocation
- role limits on profiles, invites and membership
- collection-group listing

Open: `npm test` skips these tests without `FIRESTORE_EMULATOR_HOST`, and `.github/workflows/checks.yml` does not start the emulator. CI therefore never runs them. See follow-up F2.

## 6. Pairing tokens: pass

`src/firebase/pairing/invites.ts`:

- **Random source:** `generateToken()` uses `crypto.getRandomValues(new Uint8Array(32))`, 256 bits, base64url without padding, 43 characters.
- **Length:** the rules regex `[A-Za-z0-9_-]{43}` checks it.
- **Expiry:** `inviteLifetimeMs` is 10 minutes. Rules cap `expiresAt` at `request.time + 10 min` and check `expiresAt > request.time` on claim.
- **Single use:** `usedBy == null` before, `getAfter(...).usedBy == uid` after, and `!exists(caregiver)`. Tested with concurrent claimants.
- **Fragment:** the link uses `#<profileId>.<token>`. `src/app/screens/Pair/index.tsx:187` calls `history.replaceState` to remove the hash. `Pair.test.tsx` asserts `location.hash === ""`.
- **Parsing:** `parsePairingFragment` rejects profile IDs with `/`, `.` or `..`, or longer than 128 characters.

## 7. Secrets and personal data: pass

- `.gitignore` excludes `.env*` except `.env.example`. `.env.example` has empty values. `.firebaserc` has the placeholder `YOUR_PROJECT_ID`.
- `git log --all --diff-filter=A --name-only` shows no `.env`, key, credential or service-account file ever added.
- A search of the tree and full history (`git log --all -p -G`) for Google API keys (`AIza…`), PEM private keys and `private_key` found nothing.
- No literal App Check debug token. The code sets `FIREBASE_APPCHECK_DEBUG_TOKEN = true` (generate per browser), never a value.
- No personal email addresses or local filesystem paths in the tree. Commit identities are the project's noreply address. Test and demo data use fictional names ("Sam").

## 8. App Check order: pass

- `src/firebase/client.ts` `initializeClient()` calls `initializeAppCheck` synchronously before `initializeAuth` and `initializeFirestore`.
- `FirebaseAIService` gets the app only through `appCheckReady`, which resolves after the client, and so App Check, is initialised.
- Open: `VITE_APPCHECK_DEBUG=true` is the `.env.example` default and is not restricted to dev builds. A production build made with it would use the debug provider: unregistered browsers are rejected, and the console prints a token. This is not a bypass, because debug tokens must be registered in the console, but the deploy must set it to `false`. See follow-up F3.

## 9. Microphone and camera release: fixed

| Resource | Stop | Page hide | Mode switch |
| --- | --- | --- | --- |
| Microphone (`ListeningSession`) | `stop()` stops tracks and closes the `AudioContext` | `ListeningRegistration` stops on `pagehide` and `visibilitychange` → hidden | Leaving Home stops (T14) |
| Head camera (`HeadControlAdapter`) | `stop()` stops tracks | **Fixed:** previously only cancelled gestures and kept the camera on. Now it releases the camera when hidden and reopens it when visible | Adapter `stop()` on input change |
| WebGazer (`GazeAdapter`) | `closeCamera()` aborts; `close()` stops tracks and calls `end()` | `pause()`. The camera stays open, as A7 specifies ("call `pause()` when the communication screen is hidden") | `stop()` releases tracks and calls `end()` |
| Settings device tests | tracks stopped | stopped on `visibilitychange` | — |

Fix: `src/accessibility/head/HeadControlAdapter.tsx`.

- The visibility handler now closes the tracker when hidden and reopens it when visible.
- `openCamera()` throws away a tracker that resolves while the page is hidden or after another one has opened, so a fast hide and show cannot leave a second camera running.
- New test: "releases the camera while the page is hidden and reopens it once visible" in `HeadControlAdapter.test.tsx`.

WebGazer keeping the camera on while paused follows A7. If full release on hide is wanted, the spec needs to change. See follow-up F4.

## 10. Dependencies and network: open

- **Licences:** every direct runtime and dev dependency is in `THIRD_PARTY_NOTICES.md`, with GPL-compatible licences. WebGazer's GPL notice and MediaPipe's `public/mediapipe/LICENSE.txt` are present.
  - Not listed separately: transitive code bundled into `dist/`, such as TensorFlow.js and the face-landmarks model inside WebGazer (Apache-2.0) and Workbox inside the service worker (MIT). See follow-up F5.
- **Static scan of the production bundle (`npm run build`, hosts in `dist/assets/*.js`):**

| Host | Source | Assessment |
| --- | --- | --- |
| `firebasevertexai` / `firebaseappcheck` / `securetoken` / `apis.google.com` / `www.google.com` (reCAPTCHA) | Firebase SDK | Expected |
| `tfhub.dev` | TF.js face-detection defaults inside WebGazer | Not used: WebGazer runs `runtime: "mediapipe"` with the local `faceMeshSolutionPath` |
| `www.googletagmanager.com` | Firebase trusted-types allowlist string | Not loaded (no Analytics) |
| **`odml.pa.googleapis.com/v1/log`** | `@mediapipe/tasks-vision` 1.2.3 usage logger | **Open.** Created for every task with no opt-out. POSTs a protobuf of task type, running mode and latency counters every 60 seconds while head control runs. From the code it carries no frames or landmarks, but it is a third-party call the spec does not mention |

- A follow-up used Chrome 157 with a synthetic webcam, no Firebase configuration, and all external page requests blocked by DevTools. After about a minute on Home with head control active, Chrome attempted an `OPTIONS` preflight to `https://odml.pa.googleapis.com/v1/log`. The preflight was blocked, so this run sent no telemetry payload. A configured session on real hardware still needs the network check below.

## Spec tests

- **Test 11, Private never sends: pass.** Covered by the unit tests in item 1, by the policy table in `policy.ts`, and by the absence of `inCloudParams` on the on-device-only model. The whole suite passes (`npm test`).
- **Test L, no unselected speech: pass.** Item 4 lists every call site. Tests:
  - generation completing (`RepliesSlot.test.tsx` "…speaks only the selected result")
  - prediction failures (`keeps local choices after %s…`)
  - stale and cleared requests
  - dwell cancel (`holds the question… through dwell cancel`)
  - session cleared during dwell
  - head tracking lost mid-gesture (`HeadControlAdapter.test.tsx` "never activates when the camera is covered mid-gesture"; `gestures.test.ts`)
  - gaze null or stalled prediction (`dwell.test.ts`)
  - pausing listening while speaking (`ListeningSession.test.ts`)

  In every case `speech.spoken` stays empty.

## Manual checks still needed

1. DevTools network tab during a full session (Private, Smart Hybrid, Cloud Enhanced, listening, head and gaze):
   - Private sends no request to `firebasevertexai.googleapis.com`.
   - Record what `odml.pa.googleapis.com` receives.
2. Private mode on a machine with Chrome's built-in Gemini Nano: replies arrive with `inferenceSource: ON_DEVICE` and no cloud request is made. Repeat with Nano unavailable and confirm that no request is made and the mode stays Private.
3. Real microphone:
   - The browser recording indicator turns off on Stop, on tab hide and on leaving Home.
   - DevTools › Memory shows no lingering `Blob` after transcription or cancellation.
   - IndexedDB and Cache Storage contain no audio.
4. Real camera: the indicator turns off for head mode when the tab is hidden (the fix in this review) and on switching modes. For WebGazer, it turns off on switching to head mode.
5. Production deploy: App Check enforced for Firestore and Firebase AI Logic in the Firebase console; `VITE_APPCHECK_DEBUG=false`; budget alerts and quotas set (§13 "rate limits and usage budgets").
6. Pairing on two real devices: the link fragment is gone from the address bar and history after opening, a reused link fails, and an expired link fails.

## Follow-ups

- **F1, MediaPipe usage logging.** Decide whether to accept and disclose it, or block it. Options:
  - a Content-Security-Policy `connect-src` that leaves out `odml.pa.googleapis.com` (Firebase Hosting header)
  - patching the logger
  - an upstream option if one exists
- **F2.** Run the emulator rules tests in CI: add `actions/setup-java` and `npx firebase emulators:exec … "npx vitest run tests/rules src/app/screens/Caregiver/subscriptions.emulator.test.ts"` to `checks.yml`.
- **F3.** Ignore `VITE_APPCHECK_DEBUG` in production builds (`import.meta.env.DEV &&`), or document it in T22 deploy steps.
- **F4.** If camera release on page hide must also apply to WebGazer, amend A7 and release its stream on hide.
- **F5.** Add notices for bundled transitive code (TensorFlow.js, Workbox) to `THIRD_PARTY_NOTICES.md`.
- **F6.** Settings and help text should name the MediaPipe network call if F1 keeps it.
