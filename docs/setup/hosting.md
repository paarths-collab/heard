# Hosting the judge demo

[Back to Heard](../../README.md) · [Local setup](development.md) · [Judge walkthrough](judges.md)

Current demo: https://heard-phi.vercel.app/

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

## Vercel frontend with the existing Firebase backend

The requested Vercel scope is `paarthprojects1-4530s-projects`. Firebase continues to provide Auth, Firestore, App Check and AI Logic; moving the frontend does not migrate that data or require a new backend.

Before advertising a Vercel URL to judges:

1. Deploy the static export to the intended Vercel project using the existing production Firebase configuration, with debug App Check and emulators disabled.
2. Add the final Vercel hostname to Firebase Authentication's authorized domains and the reCAPTCHA Enterprise site's allowed domains. Keep App Check enforcement enabled.
3. Preserve clean-route navigation, service-worker revalidation and camera/microphone permissions headers.
4. Verify a guest conversation, a consented Cloud AI reply, keyboard navigation and Hardware Lab on that exact hostname. Check sign-in separately.
5. Update the judge guide only with the verified public URL. Keep Firebase Hosting available as a fallback.

Firebase Hosting remains available as a fallback at https://communication-assistant-c59b8.web.app/. The Vercel production URL is https://heard-phi.vercel.app/.

To publish a locally verified export with the CLI (using its existing authorized login):

```sh
npm run build
node scripts/prepare-vercel.mjs
npx vercel link --yes --scope paarthprojects1-4530s-projects --project heard
npx vercel deploy --prebuilt --prod --scope paarthprojects1-4530s-projects
```

This is a manual static deployment, not automatic Git deployment. Public Firebase configuration is embedded during the local build; private environment files are not uploaded.

### Vercel release verification

Production deployment `dpl_2E3RUjocvegLEFKwT2vK8YGaJevu` reached READY. The public production alias responds without Vercel login. `/`, `/keyboard` and `/sw.js` returned HTTP 200 with revalidation headers. Browser checks passed for keyboard letter entry and Hardware Lab NEXT/SELECT events and selected-message display. Firebase Auth and reCAPTCHA allowed domains include `heard-phi.vercel.app`; App Check enforcement was preserved.

The first two cloud attempts returned a reCAPTCHA/App Check error. The configured site key matches the deployed page, and the new hostname is present in the allowed-domain list. After refreshing and retesting, the Vercel origin returned a real Cloud AI result in 3,337 ms. Selecting it updated the speaking display with the chosen text and Cloud AI source. This supersedes the initial failure; the Firebase fallback remains available. No production account sign-in, physical camera/microphone or caregiver round trip was tested on Vercel.

The CLI's automatic Git connection was removed: future Git pushes do not replace the manually verified export. Rebuild and run the static deployment commands above for a new Vercel release.
