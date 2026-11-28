# [PRODUCT_NAME] — Specification v1.3

v1.3 = the v1.2 blueprint below plus the amendments in this section.
**Where an amendment conflicts with the v1.2 text, the amendment wins.**

Firebase plan: the project stays on the free Spark plan. No Cloud Functions. `gemini-4-hydrogen` does not require billing.

## Amendments

### A17 — Patient-controlled adaptation (user request, 23 November 2026)

Reuse relevant replies the communicator actually selected and label their selection counts. An optional local communication profile holds an explicitly chosen reply style and at most six patient-confirmed preference/routine notes with relevance cues. A helper may draft a note, but it is saved only through a confirmation step. Do not infer permanent preferences from family speech, merely displayed suggestions or a one-time yes/no answer. Allow review, removal and reset. Keep alternatives available and let current question constraints override past habits. Profile data stays per-account on this device; guest data lasts only for the session. Sharing notes/style with cloud AI requires its own explicit permission in addition to cloud-text consent. This is contextual retrieval/prompting, not model training or clinical validation.

### A16 — Natural conversation (user request, 23 November 2026)

An explicitly started Conversation session continuously listens to the family member and requests reply suggestions after each transcribed utterance. Do not require the communicator's name or a separate request for predictions. Record next question also treats its one utterance as intended for the communicator. This overrides the name-gating requirement in §7/T14. Keep microphone off until selected, visibly indicate capture, enforce session limits and existing consent, pause capture during speech output, and resume afterward. Only a confirmed patient selection may speak or be learned. Place replies beside the conversation controls before the phrase library and alphabet on the pointer board.

### A15 — Next.js migration (user request, 22 November 2026)

Use Next.js App Router and React 19 for the application entry and build. The communication board runs on the client, retaining its existing navigation and browser services. Export static pages to `out/` for Firebase Hosting. Generate the offline worker with Workbox after the Next.js build. Firebase, consent, selection confirmation, account isolation and accessibility requirements continue to apply.


### A1 — Caregiver pairing without Cloud Functions (replaces v1.2 §6 "Caregiver pairing", the `pairingInvites` collection and the `functions/` folder)

Cloud Functions require the paid Blaze plan, so pairing uses an unguessable link checked by Firestore Security Rules.

1. On the Communicator device, the profile owner selects **Add caregiver**.
2. The client generates a token of 32 random bytes (`crypto.getRandomValues`), encoded base64url.
3. The client writes `profiles/{profileId}/invites/{token}` with `createdBy`, `createdAt`, `expiresAt` (now + 10 minutes), `usedBy: null`.
4. The screen shows a QR code and a link `https://<host>/pair#<profileId>.<token>`. The token sits in the URL fragment so it never reaches server logs.
5. The caregiver opens the link, signs in with Google, and the client commits one batch:
   - creates `profiles/{profileId}/caregivers/{caregiverUid}` with `status: "active"`, `invitedAt`, `inviteToken: <token>`;
   - updates the invite: `usedBy: <caregiverUid>`, `usedAt`.
6. Security Rules allow that caregiver document only when the invite exists, has not expired, `usedBy` was `null`, and the same batch sets `usedBy` to the caller (`getAfter`). Only the owner can read invites.
7. The owner can revoke access by setting the caregiver `status` to `"revoked"` or deleting the document. Rules check `status == "active"` on every phrase write.

A 32-byte token cannot be guessed, so no rate limiting service is needed.

### A2 — Keyboard panels must fit four targets (amends v1.2 §5)

- In **webcam gaze mode**, every screen shows at most four targets, Back included.
- Letter groups split into sub-panels of at most three letters plus Back:
  - Group 1: `A B C` / `D E F` / `G`
  - Group 2: `H I J` / `K L M` / `N`
  - Group 3: `O P Q` / `R S T`
  - Group 4: `U V W` / `X Y Z`
- A sub-panel holding a single letter (G, N) types that letter immediately.
- In pointer, head and switch modes the full group panel (up to seven letters plus Back) may be shown instead. The choice is an input-method setting, defaulting to the four-target layout for gaze and switch.
- The keyboard main screen uses section-first navigation for head, switch and gaze: choose a row, then a tile.

### A3 — Head control selection gesture (amends v1.2 §4.2)

Returning to neutral after every focus move made neutral-dwell selection fire by accident for slow movers.

- Left and right gestures move focus only. Each needs to cross the calibrated threshold, be held at least 150 ms, and return past a lower hysteresis threshold before the next gesture counts.
- Selection uses a separate gesture read from MediaPipe face blendshapes, chosen in Settings:
  - **Mouth open** (default)
  - **Brow raise**
  - **Long blink** (eyes closed at least 1 second)
- A visible progress ring shows the selection gesture building. Default hold to confirm: 600 ms, configurable 300–2000 ms.
- Neutral-position dwell remains available as an option, default 2.5 seconds.
- Tracking loss cancels any partial gesture or selection.

### A4 — Service worker for offline reload (adds to v1.2 §10 and §12)

- Use `vite-plugin-pwa` (or an equivalent Workbox setup).
- Precache: app shell, fonts, icons, MediaPipe WASM files and the Face Landmarker model, the WebGazer bundle.
- Never cache Firebase or Gemini API responses.
- The offline reload test (v1.2 §10, step 6) must pass.

### A5 — Separate cloud-only model instance for audio (amends v1.2 §7 and §9)

- Audio transcription uses its own `getGenerativeModel` instance with `mode: ONLY_IN_CLOUD` and model `gemini-4-hydrogen`.
- Audio is never passed to the hybrid text model instance.
- The audio instance is created only when cloud audio consent is on.

### A6 — Cloud model override (amends v1.2 §9)

- The hybrid text model sets `inCloudParams.model` to `gemini-4-hydrogen` (Firebase's default fallback is `gemini-3.5-flash-lite`).
- The model name is read from one config value (`VITE_CLOUD_MODEL`, default `gemini-4-hydrogen`) so it can change without code edits. Firebase Remote Config is optional.

### A7 — WebGazer configuration (amends v1.2 §4.3)

- Call `saveDataAcrossSessions(false)` unless the user opts in.
- Call `removeMouseEventListeners()` immediately after `begin()`. Calibration uses `recordScreenPosition(x, y, "click")` only, so a caregiver's mouse cannot corrupt the model.
- Keep `applyKalmanFilter(true)`.
- Hide `showVideo`, `showFaceOverlay`, `showFaceFeedbackBox` and `showPredictionPoints` outside calibration and debug views.
- Call `end()` when switching to head mode so the camera is released; call `pause()` when the communication screen is hidden.

### A8 — Phrase codes are document IDs (amends v1.2 §6 and §11)

- A phrase with a code is stored at `profiles/{profileId}/phrases/{code}` (for example `phrases/q1`). Uniqueness comes for free.
- A phrase without a code uses an ID prefixed `p_`.
- Changing a code is a batch: delete the old document, create the new one.
- Codes match `^q[0-9]{1,2}$`.

### A9 — Communicator sign-in (amends v1.2 §3 Setup)

- The Communicator cannot be expected to type a password.
- During setup, someone signs in with Google once on the Communicator's laptop. That account owns the profile (`ownerUid`). The session persists across reloads and offline.
- Caregivers join from their own devices through A1.

### A10 — Firestore offline cache (amends v1.2 §11)

- Initialise Firestore with `persistentLocalCache` and `persistentMultipleTabManager`.
- Drop the separate `offlinePhraseCache` IndexedDB store; phrases come from Firestore's cache.

### A11 — Listening session length (amends v1.2 §7)

- Default maximum session: 2 minutes. Configurable 1 to 30 minutes.
- The recording indicator stays visible for the whole session.

### A12 — Model naming (amends v1.2 §9)

- Write "Chrome's built-in Gemini Nano", not "Gemini Nano 4". Firebase's web docs do not name the version.

### A13 — Evaluation test set and metrics (adds acceptance test N to v1.2 §15)

- `docs/eval/testset.json`, created in ticket T02:
  - 20 spoken-question items, each with a list of acceptable replies.
  - 15 abbreviation items, each with its target sentence.
- Metrics, run for on-device Nano and for cloud Hydrogen on the same items:
  - Reply hit rate: an acceptable reply appears in the top 4 (normalised match, or marked acceptable by a human in the evaluation screen).
  - Abbreviation hit rate: the target sentence appears in the top 4 (normalised exact match).
  - Latency: median and 95th percentile.
  - Selections per message compared with letter-by-letter spelling on the four-group keyboard.
- **Test N:** the evaluation screen runs the set and shows real results. Numbers used in the video come from these runs.

### A14 — Optional single-call fast path (adds to v1.2 §7)

- When both cloud audio consent and cloud text permission are on, one `gemini-4-hydrogen` request may take the audio and return `{"transcript": "...", "suggestions": [...]}`.
- Otherwise transcription and reply generation stay separate calls, so text generation can run on-device.

---

# [PRODUCT_NAME] — Product Specification & Build Blueprint v1.2

**Status:** Final implementation plan  
**Primary target:** Firebase #BuildHybridAI 2026 — Web/Chrome  
**Example story:** `[STORY_PLACEHOLDER]`  
**Repository license:** GPL-3.0-or-later

## 1. Product objective

Build a browser-based communication assistant for people who have difficulty speaking or physically selecting letters.

The application must let a user:

1. Control the communication interface without relying on their hands.
2. Respond to spoken questions with personally relevant AI suggestions.
3. Type shortened sentences using an accessible keyboard.
4. Speak saved phrases instantly.
5. Have family members configure approved phrases remotely.
6. Communicate when internet connectivity or AI is unavailable.

The application must never automatically speak an AI-generated answer. Only a selection initiated by the Communicator can trigger speech.

**Primary success condition:** Someone asks a spoken question, the application transcribes it, generates possible replies, and the Communicator selects and speaks one without touching the computer.

## 2. Supported platforms

### Communicator — Desktop

Required: Chrome desktop version 139 or later, with the appropriate Firebase local-model prerequisites enabled.

Required hardware:
- Webcam for camera-based control.
- Microphone for listening.
- Audio output.
- Sufficient memory and storage for the local model, when supported.

### Caregiver — Phone or laptop

Responsive browser dashboard for creating, editing, pinning, and synchronizing approved phrases.

### Mobile communication

A full mobile communicator with native on-device Gemini inference is excluded from v1.2.

The application may display a basic touch-based communication interface on phones, but it must not claim that the Firebase desktop web local model runs on mobile Chrome.

## 3. Application screens

Create seven screens.

| Screen | Exact purpose |
|---|---|
| Setup | Sign-in, permissions, model readiness, accessibility calibration, audio and privacy setup |
| Home | Main communication interface with replies, essential phrases, and navigation |
| Keyboard | Accessible sentence composition and prediction |
| Phrase Library | Browse and speak locally stored phrases |
| Caregiver Dashboard | Family pairing and phrase management |
| Settings | Input method, voice, privacy, listening, model readiness |
| AI Dashboard | Real inference sources, success measurements, and offline status |

### Home screen structure

Use three sections of four selectable tiles:

- **Replies:** Up to four personalized answer suggestions.
- **Essentials:** Four pinned communication phrases.
- **Actions:** Keyboard, Phrase Library, Listening, Settings.

For head or switch input, select a section first, then one of its four tiles.

For webcam gaze mode, show only the active four-tile section in a large 2×2 layout; section switching must be available through an accessible section selector.

All selection methods use the same underlying action handlers so there is only one implementation of speaking, navigating, or selecting a suggestion.

### UI states

Every AI-related screen must support:

- Ready.
- Generating.
- Result available.
- Model unavailable.
- Network unavailable.
- Permission required.
- Error and retry.

Buttons must not move unexpectedly while a person is trying to select them.

## 4. Hands-free input implementation

Build four input adapters.

### 4.1 External eye tracker

Accept the pointer positions generated by an existing eye-tracking device.

A pointer remaining inside a tile for 1.5 seconds activates it.

Reset selection progress if the pointer leaves the tile.

Allow the dwell time to be configured from 0.8 to 3 seconds.

### 4.2 Head movement — MediaPipe

Process webcam frames locally with MediaPipe Face Landmarker.

Calibration measures the user's neutral position and comfortable left/right movement range.

Interaction:
1. A deliberate left gesture moves focus backward.
2. A deliberate right gesture moves focus forward.
3. One completed gesture advances focus one position only.
4. Returning to a neutral head position begins a 1.3-second selection timer.
5. Remaining neutral completes selection.
6. Another movement cancels the timer.
7. Tracking loss cancels selection.

A gesture must cross the calibrated movement threshold and return to neutral before another gesture is registered.

Two-stage navigation is required for groups of buttons: choose the section, then the individual button.

### 4.3 Webcam eye estimation — WebGazer

Use the `webgazer` package.

This feature is experimental.

Implementation:
1. Request camera permission.
2. Show a nine-point calibration screen.
3. Display one large target at a time.
4. Allow the user to settle their gaze on each target.
5. Collect calibration samples using WebGazer's `recordScreenPosition()` API.
6. Measure gaze accuracy on separate validation targets.
7. Map predicted gaze coordinates to four large screen regions.
8. Use a dwell timer to activate the selected region.

Never automatically report successful calibration without measuring it.

If validation fails, disable webcam gaze selection and offer head tracking, external eye tracking, or switch scanning.

Use WebGazer's smoothing support and avoid storing calibration information across sessions unless explicitly enabled.

### 4.4 Single-switch scanning

Automatically highlight sections or tiles one at a time.

A switch-generated Enter or Space key event selects the current target.

Default scan interval: 1.5 seconds.

Configurable interval: 0.8–3 seconds.

Switch scanning must be usable without a mouse.

### Camera resource rule

Only one camera tracking engine may be active at a time:

- MediaPipe head mode, OR
- WebGazer eye mode.

Stop or pause the inactive tracking engine.

Do not run both concurrently.

Camera frames must never be sent to Gemini for controlling the interface.

## 5. Accessible keyboard

Use a four-group alphabet.

| Group | Letters |
|---|---|
| 1 | A B C D E F G |
| 2 | H I J K L M N |
| 3 | O P Q R S T |
| 4 | U V W X Y Z |

### Keyboard main screen

Four rows:

**Row 1:** Four sentence predictions.

**Row 2:** Four letter groups.

**Row 3:** Space, Delete, Numbers, Speak.

**Row 4:** Home, Phrases, Clear, More Suggestions.

Selecting a letter group opens a panel with up to seven letters and a Back button.

Selecting a letter appends it to the current composition and returns to the group keyboard.

The screen must preserve the entered text during navigation.

### Shortened-sentence expansion

Example:

`iwgtb` → "I want to go to bed."

Process:
1. Match the entered initials against saved phrases.
2. Rank local matches by previous usage.
3. Request additional possibilities from Gemini after a short input pause or explicit Predict action.
4. Check that generated sentences match the initials.
5. Remove duplicates.
6. Display up to four candidates.
7. Allow continued spelling if no candidate is correct.

### Next-word suggestions

Use a local word-frequency table based on approved and previously selected messages.

Do not call a generative AI model after every keystroke.

The app must always provide a route back to manual spelling.

## 6. Saved phrases and family shortcuts

The caregiver can configure shortcuts such as:

- `q1` = "I want to go to the washroom."
- `q2` = "Please adjust my pillow."
- `q3` = "I need help."

Codes must be unique within one Communicator profile.

Each phrase contains:
- `id`
- `code`
- `text`
- `category`
- `pinned`
- `displayOrder`
- `updatedAt`

A phrase can be selected by its visible tile or by entering the code using the accessible keyboard.

On selection:
1. Retrieve locally stored text.
2. Show the exact phrase.
3. Speak it.
4. Optionally update local usage frequency.

No Gemini request is made.

### Caregiver pairing

Use a six-digit, one-time pairing code.

A Firebase Cloud Function creates and validates the code.

Requirements:
- Expires after 10 minutes.
- Single use.
- Rate-limited.
- Only authenticated users can pair.
- Only the assigned caregiver may edit approved phrase data.
- Removing caregiver access prevents further changes.

Approved phrase data synchronizes through Firestore.

Private communication transcripts are never automatically shared.

## 7. Microphone listening and speech transcription

The microphone is disabled by default.

The user starts a visible listening session. Other people in the room must be informed when recording is enabled.

### Listening behavior

- Maximum session duration: two minutes.
- Capture one utterance at a time.
- Maximum utterance length: 12 seconds.
- End the utterance following approximately 700 milliseconds of detected silence.
- Stop listening while the device itself is speaking.
- Immediately stop when the user selects Stop Listening.

Use Web Audio API sound-level detection to segment audio.

Because sound-level detection is imperfect, add a **Record Next Question** control for noisy environments.

### Cloud transcription

Use Gemini 4 Hydrogen through Firebase AI Logic.

Before an audio request:
1. Confirm cloud audio consent.
2. Record a supported audio format.
3. Send the short recording with a transcription prompt.
4. Return the transcript.
5. Delete the temporary recording after completion or cancellation.

### Optional local transcription

Enable local browser speech recognition only on devices where support and offline operation have been verified.

If unsupported, show that offline transcription is unavailable.

### Detecting questions addressed to the user

Store:
- Primary display name.
- User-configured alternate names.
- Alternate speech-recognition spellings.

Match the name or aliases in the transcript.

For longer names, permit narrowly constrained spelling differences. For short names, use exact alias matching.

A name match means the question may be addressed to the Communicator; it is not proof of speaker identity.

If the name is not detected, offer a **Reply to Last Question** action.

Never implement automatic speaker identification in v1.2.

## 8. Personalized AI prediction

The prediction engine receives:

- Current question.
- At most three recent conversation utterances.
- At most five relevant approved phrases.
- At most three previously selected responses.
- Language.

### Generation procedure

1. Find relevant saved responses locally.
2. Construct a compact prompt.
3. Generate short answer possibilities using Firebase AI Logic.
4. Validate the output.
5. Remove duplicates and unsuitable candidates.
6. Rank suggestions using current context and approved personal history.
7. Return up to four suggestions.

The model produces candidate answers, not decisions on the user's behalf.

### Required model output

The model returns:

`{"suggestions":["Yes, please.","No, thank you.","Maybe later."]}`

The application—not the model—attaches processing-source metadata.

### Memory

Save only phrases the user actually chooses and permitted personal preferences.

Never learn preferences from suggestions that were displayed but not selected.

Private history stays in local IndexedDB storage.

Recent session transcripts are cleared when the listening session ends.

Provide a history deletion action.

## 9. Firebase AI model strategy

### Local model

Gemini Nano 4 through Firebase AI Logic.

Tasks:
- Short reply generation.
- Abbreviation expansion.
- Short text rewriting.

### Cloud model

`gemini-4-hydrogen` through Firebase AI Logic.

Tasks:
- Short recorded-audio transcription.
- Complex response prediction.
- Difficult sentence expansion.
- Cloud fallback.
- Optional longer message drafting.

### Three user-facing modes

| Mode | Firebase text inference | Behavior |
|---|---|---|
| Private | `ONLY_ON_DEVICE` | Never fall back to cloud text AI |
| Smart Hybrid | `PREFER_ON_DEVICE` | Local first; consented cloud fallback |
| Cloud Enhanced | `ONLY_IN_CLOUD` | Cloud AI, with local essential communication remaining available |

Private is the default.

Cloud text consent and cloud audio consent are separate.

A local model failure must never silently change Private mode.

### Judge-accessible cloud mode

If the local model is unavailable, show:

"On-device AI isn't available in this browser. Saved communication still works."

Provide one accessible action:

**Allow Cloud AI Predictions**

The action must explain what text may be sent to the cloud. After confirmation, enable Smart Hybrid mode.

Do not enable microphone uploads through that action.

### Tracking inference

Use the actual Firebase `inferenceSource` result:

- `ON_DEVICE`
- `IN_CLOUD`

Label deterministic phrase retrieval separately.

Record model response time and source only after completion.

## 10. Offline behavior

### Always available after local setup and caching

- Accessible phrase selection.
- Shortcut codes.
- Local phrase search.
- Manual shortened-letter keyboard.
- Local next-word ranking.
- Head or gaze control when tracking models and resources are cached.
- Speech output when a tested local voice is installed.

### Available when local Gemini has been successfully prepared

- Local response prediction.
- Local abbreviation expansion.

### Requires connectivity

- Hydrogen audio transcription.
- Hydrogen cloud text generation.
- Caregiver synchronization with Firestore.

### Offline AI test

Before promising offline AI in the demo:
1. Initialize App Check and Firebase AI Logic.
2. Download and initialize the local model through a user action.
3. Generate one real local response.
4. Disable all networking.
5. Generate a new local response.
6. Reload the application while disconnected.
7. Attempt another local response.
8. Record each outcome.

A model working locally while online does not prove every offline startup path works.

### Offline speech test

Use `speechSynthesis.getVoices()` and check `localService`.

Disconnect from the internet and actually speak a test phrase.

Only mark voices as offline-ready when playback succeeds.

## 11. Database specification

### Firestore

**`profiles/{profileId}`**

- ownerUid
- displayName
- nameAliases
- language
- createdAt

**`profiles/{profileId}/caregivers/{caregiverUid}`**

- role
- invitedAt
- status

**`profiles/{profileId}/phrases/{phraseId}`**

- code
- text
- category
- pinned
- displayOrder
- updatedBy
- updatedAt

**`pairingInvites/{inviteId}`**

- profileId
- codeHash
- expiresAt
- usedAt
- attempts

Pairing invite data must be accessed only through protected backend functions.

### Local IndexedDB

**`localPreferences`**
- privacy mode
- selected voice
- accessibility input mode
- dwell duration
- calibrated settings

**`selectedResponses`**
- response text
- usage count
- most recent use
- optional approved context keywords

**`offlinePhraseCache`**
- approved phrase records

**`localEvaluation`**
- prediction timing
- selection counts
- prediction results
- inference-source counters

Do not store raw audio, camera video, or full private transcripts in cloud databases.

## 12. Application architecture

Use a React + TypeScript frontend.

Organize the code into:

**`src/app/`** — Routing, user sessions, screens, and application state.

**`src/accessibility/`** — Head tracker, gaze tracker, pointer dwell, single-switch scanning, and selection controller.

**`src/communication/`** — Phrase lookup, keyboard, abbreviation handling, next-word prediction, and speech output.

**`src/listening/`** — Microphone capture, audio segmentation, transcription, and question matching.

**`src/ai/`** — Firebase model initialization, inference routing, prompts, validation, personalization, and response ranking.

**`src/firebase/`** — Firebase initialization, Authentication, App Check, Firestore, and synchronization.

**`src/storage/`** — IndexedDB storage and offline cache.

**`src/evaluation/`** — Accuracy tests, latency measurements, and dashboards.

**`functions/`** — Secure caregiver pairing and access management.

**`public/`** — Icons, offline assets, and locally bundled tracking resources where licensing permits.

**`tests/`** — Unit tests, simulated navigation tests, integration tests, and fixture data.

All accessible input methods must call the same central selection controller.

The selection controller dispatches an action only when the active input method confirms a selection.

## 13. Privacy and security

- Firebase Authentication identifies accounts.
- Firestore Security Rules restrict profile and phrase access.
- App Check protects supported Firebase operations.
- Backend functions handle pairing securely.
- Camera video stays on the device.
- Recordings require cloud-audio consent before upload.
- Cloud-text fallback requires explicit consent.
- Private response history remains local.
- Essential communication works without sending any AI request.
- Never put service-account credentials or App Check debug secrets in the repository.
- Use rate limits and usage budgets for cloud requests.

Use fictional demonstration data unless real participants have explicitly consented.

## 14. Repository licensing

Use GPL-3.0-or-later for the project.

Required:
- Full GPLv3 license text in `LICENSE`.
- `"license": "GPL-3.0-or-later"` in `package.json`.
- Third-party licenses documented in the README or notices file.
- Preserve original WebGazer copyright and license notices.
- Preserve notices for Apache- and MIT-licensed dependencies.
- Do not claim third-party packages have been relicensed as GPL.

Treat licensing details as a compliance checklist, not legal advice.

## 15. Core acceptance tests

The finished app must demonstrate:

**A. Hands-free control:** Select a phrase through actual head movement, an existing eye tracker, or switch input without manually clicking.

**B. Family management:** Create a phrase from a phone, synchronize it, and activate it from the communicator device.

**C. Listening:** Capture a real spoken question and transcribe it through Hydrogen with consent.

**D. AI prediction:** Generate candidate replies based on the question and selected personal history.

**E. User control:** Speak only the answer explicitly selected.

**F. Abbreviation typing:** Enter `iwgtb` through accessible controls and receive valid expansions.

**G. Local AI:** Complete a real Firebase Nano text request on a supported desktop.

**H. Cloud AI:** Complete a real Hydrogen request.

**I. Hybrid routing:** Demonstrate actual automatic local-to-cloud fallback with consent and inspect `inferenceSource`.

**J. Offline essentials:** Disconnect networking, select a cached phrase, and speak it using a verified local voice.

**K. Gaze tracking:** Validate webcam eye-control accuracy before describing the feature as working.

**L. Safety:** Tracking loss, transcription errors, or prediction failures never cause unselected speech.

**M. Judge experience:** A judge without a local model can use essential phrases and explicitly enable cloud suggestions.

## 16. Non-goals

Do not build the following into Version 1.2:

- Full native Android/iOS applications.
- Medical-grade eye tracking claims.
- Automatic interpretation of the user's emotions.
- Automatic speaking of AI predictions.
- Voice cloning.
- Always-on hidden room recording.
- Identification of individual speakers by voice.
- Medical diagnosis.
- Cloud video analysis for controlling the interface.
- Automatic caregiver access to private history.
- Complex multi-agent systems.

## 17. Definition of complete

Version 1.2 is complete when the application has working accessible controls, local phrases, caregiver management, real recorded-audio transcription, AI response generation, Firebase hybrid inference, safe fallback, and an accurate public demo.

The repository must contain the actual working application, source code, required licensing, setup instructions, and documented limitations.

The product name and story may be changed without changing this contract.

**Final product promise:** Help a person communicate with fewer physical actions, using AI to offer relevant choices while leaving the final message entirely under their control.
