# Run Heard locally

[Back to Heard](../../README.md) · [Hosting](hosting.md) · [Architecture and privacy](../architecture.md)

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
npx firebase emulators:exec --only firestore,auth --project demo-communication-assistant "npm test -- --maxWorkers=2"
```

For the owner’s final deploy, set the real web config and Enterprise site key in `.env.production.local` or the build environment. Set **both** `NEXT_PUBLIC_APPCHECK_DEBUG=false` and `NEXT_PUBLIC_USE_EMULATORS=false` there, even if `.env.local` enables local debugging. Build again before uploading. The repository supplies the Hosting rewrite, camera and microphone permissions policy, Firestore rules and indexes.

```sh
npm run build
cp LICENSE THIRD_PARTY_NOTICES.md out/
npx firebase deploy --only hosting,firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```

Open the HTTPS **Hosting URL** printed by the CLI at `/setup`. Try Google sign-in and select an essential phrase in desktop Chrome. Put that verified URL in the judge guide and submission.


For the current hosted model override and observed timings, see [Hosting](hosting.md). Camera and microphone features require browser permission; essential phrases and manual spelling do not need AI.
