# Hosting the judge demo

[Back to Heard](../../README.md) · [Local setup](development.md) · [Judge walkthrough](judges.md)

Current demo: https://communication-assistant-c59b8.web.app/

Heard exports a static site to `out/`. Deploy it to the Firebase project configured in `.firebaserc`; no Cloud Functions or paid hosting plan is required for the existing setup.

## Before deployment

1. Authorize the Firebase CLI with an account that has access to the configured project.
2. In Google Cloud reCAPTCHA Enterprise, create a score-based website key for the actual Hosting domain. Register that key for the same Firebase web app in App Check. Keep App Check enforcement enabled.
3. Set `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` in the private local environment. Set `NEXT_PUBLIC_APPCHECK_DEBUG=false` and `NEXT_PUBLIC_USE_EMULATORS=false`. The Firebase web configuration must belong to the same project. Never embed an App Check debug token or service-account credential in the bundle.
4. Verify that Google sign-in is enabled and the Hosting domain is in Firebase Authentication's authorized domains.
5. Confirm Firebase AI Logic is enabled with the Gemini Developer API and the configured model is available.

The current demo uses `NEXT_PUBLIC_CLOUD_MODEL=gemini-3.5-flash-lite` for faster cloud responses. The AI gateway explicitly requests MEDIUM reasoning for that model and for Hydrogen. Set this override when reproducing the demo; without it the source default is Hydrogen. Four live demo requests measured approximately 3.2–4.1 seconds; this is a small observed sample, not a latency guarantee.

## Build and deploy

Use Node 24 LTS and run:

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx firebase deploy --only hosting
```

The existing Hosting configuration provides static assets, SPA navigation and service-worker cache headers. Hosting-only deployment does not deploy Firestore rules or indexes; inspect their deployed state before claiming caregiver features are ready.

## Verify the returned public URL

- Open a fresh browser session and complete the guest demo.
- Select a reply and listen for speech; generation must never speak automatically.
- With explicit cloud-text consent, obtain a real Cloud AI reply. Keep cloud audio off for this check.
- Verify keyboard, essential phrases, Hardware Lab NEXT/SELECT, navigation, and offline reload after the worker activates.
- With two authorized test accounts, verify sign-in, pairing, phrase updates, raised alerts, acknowledgement, and cancellation.
- Confirm the production build does not generate an App Check debug token or connect to emulators.

A successful upload alone does not establish that cloud AI or caregiver functionality works. Record the actual checks and unresolved limitations in the ticket report.
