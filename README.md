# Heard

*Your words, your choice, your voice.*

Heard helps people who have difficulty speaking or selecting letters. The communicator can speak a pinned phrase, spell a message, or choose from up to four replies to a spoken question. A pointer or external eye tracker, a single switch, calibrated head movement, and experimental webcam eye tracking (on-device MediaPipe iris tracking) all use the same selection controller. Free system tools that move the pointer, such as Mac Head Pointer, Chromebook Face control, Camera Mouse or iOS Eye Tracking, work through pointer dwell; Settings, Access, Free access tools lists them for each device. An open-hardware Arduino switch box (`firmware/`) connects over USB with Web Serial; the Hardware Lab page runs its real firmware in an emulator. A generated reply stays silent until the communicator selects it. Paired caregivers can manage approved phrases from a phone or laptop.

## Why it matters

Conversation moves faster than letter-by-letter spelling. For someone who cannot speak easily, and may not move their hands easily either, every extra selection costs time and energy. Heard listens to what a family member asks and offers short replies in the person's own preferred wording, so many answers take one selection instead of dozens. The person stays in control: nothing is spoken until they choose it.

## How it uses Firebase AI Logic hybrid inference

All model calls go through `src/ai/FirebaseAIService.ts`, built on `firebase/ai`. A privacy mode chosen by the user maps to an inference mode in `src/ai/policy.ts`:

- **Private** (default): `ONLY_ON_DEVICE`. Replies come from Chrome's built-in Gemini Nano, and no text leaves the device.
- **Smart Hybrid**: `PREFER_ON_DEVICE` when cloud text consent is on. On-device first, cloud Gemini when the local model is unavailable.
- **Cloud Enhanced**: `ONLY_IN_CLOUD`, with cloud text consent.

Each suggestion shows a **Device AI** or **Cloud AI** badge taken from the SDK's reported inference source. Saved phrases, shortcut codes and the keyboard work with no network and no model.

Trying the hosted demo? Start with the [judge walkthrough](docs/setup/judges.md).

## Run against a new Firebase project

Use desktop Chrome 139 or later for the communicator, speakers for speech, and Node.js 24 LTS (24.15 or newer in the 24.x line) with npm for development. A webcam is needed only for camera control and a microphone only for listening. Start online for sign-in and profile creation.

1. Create a Firebase project on the Spark plan. Under **Project settings → Your apps**, register a **Web** app and open its SDK configuration. Note the project ID. [Firebase console](https://console.firebase.google.com/)
2. Open **AI Logic → Get started**, select **Gemini Developer API**, and finish the guided API setup. The app uses the Firebase web configuration. Keep the separate Gemini API key out of the client. [Firebase AI Logic setup](https://firebase.google.com/docs/ai-logic/get-started)
3. In **Authentication → Sign-in method**, enable **Google**, choose a project support email and save. In **Authentication → Settings → Authorized domains**, add `localhost` for development and ensure your Hosting domain is listed.
4. In **Firestore Database**, create the **(default)** database in Standard edition, select a location and start in production mode. Deploy the repository rules and indexes below before first sign-in so the communicator can create a profile and its essential phrases.
5. In the same Google Cloud project, create a **score-based reCAPTCHA Enterprise web key** for the hostname(s) where judges will open the app, such as `YOUR_PROJECT_ID.web.app`. In Firebase **App Check → Apps**, register the web app with **reCAPTCHA Enterprise** and enter that site key. Under **App Check → APIs**, enable or confirm enforcement for Firebase AI Logic and Cloud Firestore. Local development uses the debug provider. [App Check setup](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)

From the root of the clone, install the locked dependencies and create a local configuration file.

```sh
npm ci
cp .env.example .env.local
```

The app uses Next.js App Router with a browser-only communication board and static production export. Its existing React Router navigation keeps the listening session and accessibility controller alive between screens.

Fill in `.env.local` from the registered web app. Next.js reads these settings at startup and embeds them at build time.

| Variable | Value for local development against your project |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Web configuration’s `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `appId` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `storageBucket` if present |
| `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` | Public Enterprise site key from step 5 |
| `NEXT_PUBLIC_APPCHECK_DEBUG` | `true` for this local browser |
| `NEXT_PUBLIC_USE_EMULATORS` | `false` |
| `NEXT_PUBLIC_CLOUD_MODEL` | `gemini-4-hydrogen`, the project default |

Existing `VITE_*` settings are accepted through an explicit public-key allowlist in `next.config.mjs`. New configuration should use `NEXT_PUBLIC_*`.

Use the CLI installed by `npm ci`. Replace `YOUR_PROJECT_ID` in the command with the same project ID as the web app.

```sh
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
npm run dev
```

Open the printed localhost URL at `/setup`. In Chrome DevTools **Console**, copy the SDK-generated App Check debug token. In Firebase **App Check → Apps → your web app → Manage debug tokens**, register that token and reload the page. Keep the token private and out of all `NEXT_PUBLIC_` variables. Choose **Sign in with Google** and allow the popup. After sign-in, finish Setup with **Pointer dwell** and **Private** to try a pinned phrase on Home. Restart Next.js after changing environment values. [Debug provider instructions](https://firebase.google.com/docs/app-check/web/debug-provider)

## Run with Auth and Firestore emulators

For local sign-in and phrase testing, install Java 21 or later. Use these settings in `.env.development.local` to override the shared values during `npm run dev`. The example uses a fictitious project and needs no Firebase login.

```dotenv
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-communication-assistant
NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-communication-assistant.firebaseapp.com
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abcdef
NEXT_PUBLIC_APPCHECK_DEBUG=true
NEXT_PUBLIC_USE_EMULATORS=true
```

Run `npm run emulators` in one terminal and `npm run dev` in another. Open `/setup` and choose a test identity in the emulated Google popup. Auth listens on port 9099 and Firestore on 8080. Use the real-project setup for cloud AI and reCAPTCHA verification. Remove the development overrides when returning to that project.

## On-device AI and cloud consent

Chrome’s built-in Gemini Nano requires an eligible desktop and enough free storage and memory. While online, update Chrome, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` as directed by Firebase, and relaunch. In **Setup** or **Settings → Privacy and AI → On-device AI**, select **Prepare on-device AI** to start the download and wait for **Ready on this device**. If preparation is unavailable, continue with Essentials, saved shortcuts and manual spelling. The mobile caregiver dashboard does not need Nano. [Firebase’s Chrome setup and device requirements](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)

| Privacy mode | Reply suggestions and abbreviation expansions |
| --- | --- |
| **Private** (default) | Uses the on-device model. Both cloud permissions are off. Saved phrases and local keyboard predictions work when the model is unavailable. |
| **Smart Hybrid** | Tries Nano first. With **Cloud text** enabled, Firebase may fall back to the cloud model. Without permission, text stays on the device for inference. |
| **Cloud Enhanced** | Uses the cloud model for generative text after **Cloud text** is enabled. |

The **Device AI** and **Cloud AI** badges on predictions identify the actual response source from Firebase’s `inferenceSource` (`on_device` or `in_cloud`). Home also labels suggestions retrieved from **Saved phrase** or **Selected history**. Selecting a keyboard expansion fills the draft. Select **Speak** to read it aloud.

Microphone use is optional. Start a visible listening session with everyone’s knowledge. Listening can use local speech recognition when Chrome reports it available. Cloud transcription requires separate **Cloud audio** consent in a cloud-capable mode and uses its own cloud-only model instance. Enabling cloud text alone keeps microphone uploads off.

## Privacy and offline use

- Firestore stores the owner profile, approved phrases, short-lived pairing invites and caregiver access records. An owner can revoke a caregiver. Pairing uses a single-use link valid for ten minutes and a rules-checked Firestore batch on Spark.
- Audio clips and recent transcripts stay in memory during a session. The app never saves them or camera frames to Firestore. Camera tracking runs locally. With cloud text permission, a request may include the question or abbreviation, configured name, up to three recent utterances, five relevant approved phrases and three selected replies.
- Preferences and optional selected-reply history stay in the device’s IndexedDB. Only confirmed replies contribute to that history. In Settings, the communicator can disable history or clear it.
- For offline use, load the **production build** online, sign in, sync phrases and let the service worker finish its first installation. It precaches the shell and tracking assets. Firestore maintains its own local phrase cache. The service worker does not cache Firebase or Gemini responses. For audible offline speech, install an English local voice, select it in **Audio output**, disconnect and use **Check offline voice**. [Offline walkthrough](docs/testing/offline.md)

## Test, build and deploy

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

Preview serves the Next.js static export from `out/` at `http://127.0.0.1:5173`. `npm run dev` runs at `http://127.0.0.1:5175`, so an installed preview's service worker cannot serve cached production pages over the development server. Offline installation is available in the production preview. To include Firestore rules and caregiver subscription tests, stop any running emulator suite and run the tests inside a fresh one (Java 21+).

```sh
npx firebase emulators:exec --only firestore,auth --project demo-communication-assistant "npm run test"
```

For the owner’s final deploy, set the real web config and Enterprise site key in `.env.production.local` or the build environment. Set **both** `NEXT_PUBLIC_APPCHECK_DEBUG=false` and `NEXT_PUBLIC_USE_EMULATORS=false` there, even if `.env.local` enables local debugging. Build again before uploading. The repository supplies the Hosting rewrite, camera and microphone permissions policy, Firestore rules and indexes.

```sh
npm run build
cp LICENSE THIRD_PARTY_NOTICES.md out/
npx firebase deploy --only hosting,firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```

Open the HTTPS **Hosting URL** printed by the CLI at `/setup`. Try Google sign-in and select an essential phrase in desktop Chrome. Put that verified URL in the judge guide and submission.

## Architecture

| Directory | Responsibility |
| --- | --- |
| `src/app/` | React routes, screens, service providers and PWA update UI |
| `src/accessibility/` | Input adapters, calibration and shared selection confirmation |
| `src/communication/` | Saved-phrase lookup, keyboard, local predictions and speech output |
| `src/listening/` | Microphone capture, segmentation, transcription coordination and name matching |
| `src/ai/` | Firebase AI Logic, consent checks, inference routing, prompts and response validation |
| `src/firebase/` | App Check, Auth, Firestore cache, phrase sync and caregiver pairing |
| `src/storage/` | IndexedDB preferences, selected responses and local evaluation events |
| `src/contracts/` | Shared service interfaces and test doubles |
| `src/evaluation/`, `docs/eval/`, `spikes/` | Evaluation module, fixed test set and developer measurement harness |
| `public/`, `tests/` | Self-hosted tracking assets, shared test setup and rules tests (unit tests also live beside source) |

## Known limitations

- Real Nano and cloud hit rates, latency, fallback, microphone accuracy and offline Nano behaviour have no recorded device measurements. Offline shell tests used simulated storage and speech. Audible offline speech still needs a device check. [Spike results](docs/spikes/RESULTS.md) · [Offline report](docs/reports/T17.md)
- Head gestures have synthetic test coverage. Calibrate before use. Real-camera performance and tracking loss still need a hardware trial. [Head-control report](docs/reports/T19.md)
- Webcam gaze is experimental. It requires nine-point calibration and a pass on four separate validation targets. Lighting and accuracy have yet to be measured on a participant. If validation fails, use pointer dwell, head control or switch scanning. [Gaze report](docs/reports/T20.md)
- The privacy review found a MediaPipe head-tracking usage logger for task and latency counters at `odml.pa.googleapis.com`. A real network trace is pending. WebGazer pauses on tab hide and may keep the camera on until the input method changes. Live App Check enforcement and real-device camera and microphone release still need verification. [Privacy review](docs/testing/privacy-review.md)

## Licence

This project uses **GPL-3.0-or-later** because it distributes WebGazer for experimental gaze control. Dependencies and model assets retain their respective licences and copyright notices. [GNU GPLv3](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
