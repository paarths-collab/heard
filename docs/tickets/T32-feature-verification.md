# T32 — Verify and repair the requested feature set

User-directed follow-up, 30 November 2026.

## Scope

Existing communication, listening, AI, accessibility, caregiver, storage, evaluation and PWA implementations and their regression tests. The clickthrough follow-up also covers setup, navigation, labs, caregiver and account journeys, the local preview and offline build, and the audited ticket runner recovery path. Fix reproducible defects in these paths. Use separate agents for patient flows, access controls and caregiver flows within this ticket. Report in docs/reports/T32.md.

The help alert acknowledgement may carry the alert version through `src/contracts/alerts.ts` and `src/contracts/fakes/InMemoryHelpAlerts.ts`. The caregiver track also owns the alert state in `src/app/layout/` and the corresponding tests.

The judge-demo follow-up includes shared theme and layout CSS, navigation, question presentation, welcome/demo instructions and `docs/setup/judges.md`. Restore the normal browser viewport after responsive checks.

The Arduino readiness follow-up includes `firmware/`, `public/firmware/`, the serial adapter and firmware emulator tests. Verify the shipped firmware against its source and document physical-device checks separately from browser emulation.

The user clarified that the judges will receive the available browser experience, with no USB board. Keep the Arduino demonstration in Hardware Lab and describe the included capabilities. Physical upload and new USB connection behavior are outside this follow-up.

## Acceptance

The latency follow-up includes cloud generation settings and semantic retrieval, repeated hosted timing checks, desktop/mobile UI verification, and the user-requested Vercel frontend deployment with Firebase retained as the backend. Deployment configuration and documentation are in scope; no Git publication is authorized.

The user-authorized hosting follow-up covers `.firebaserc`, `firebase.json`, local environment configuration, Firebase Hosting deployment to the existing configured project, production App Check/domain setup, and a public-site smoke check. Do not enable paid billing or publish credentials. Record deployment and verification evidence separately from the local checks.

- Report late Firestore write rejection while speech remains immediate.
- Let a physical Arduino reach the registered Hardware Lab exit.
- Preserve the current question and session deadline through helper commands.
- Exclude older evaluation outputs potentially containing personal notes.
- Retain unsent question edits across automatic update checks.
- Require personalization-sharing permission for selected reply history in cloud-capable prompts.
- Replay the available patient and caregiver journeys in a local browser. Fix observed blockers and recheck the affected journeys.
- Preserve interrupted ticket work when the development runner resumes or retries.
- Make the sample conversation discoverable after the first visit, explain selected speech and distinguish the sample from live microphone use.
- Check desktop and narrow layouts for clipping and keep assistive targets at least 120 px.
- Verify the Uno firmware, pin wiring, debounce, help hold and serial handshake. Check for a connected physical board and report its actual readiness.
- Run typecheck, lint, tests, build and emulator authorization tests.
- Identify physical-device and production checks that remain unverified.

## Judge documentation follow-up

User-authorized scope: concise `README.md`; `docs/architecture.md`; `docs/setup/` judge, development and hosting guides; `firmware/README.md`; `demo-video/README.md` and generated presentation images. Preserve technical setup instructions in linked guides, include workflows and wiring, and distinguish verified behavior from manual checks. Record results in `docs/reports/T32.md`. Existing unrelated application edits are outside this documentation follow-up.

The Vercel follow-up includes `scripts/prepare-vercel.mjs`, ignored `.vercel/` output, deployment to the user-selected personal team, Firebase authorized-hostname configuration and judge-guide links. Keep Firebase Hosting available.
