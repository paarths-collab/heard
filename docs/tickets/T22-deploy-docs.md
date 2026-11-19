# T22 — Deploy, README, notices

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T17 | Build | `t22-deploy-docs` |

## Goal

A hosted demo judges can open, and a README that lets anyone run the project.

Deploying and pushing need your Firebase and GitHub login. The agent prepares everything; you run the final deploy.

## Read first

- `docs/SPEC.md` §2, §14, §17
- Hackathon requirements: public repo, visible open-source licence, setup instructions

## Scope

`README.md`, `THIRD_PARTY_NOTICES.md`, `firebase.json`, `docs/setup/**`.

## Requirements

1. README sections:
   - What it is (product name placeholder), who it helps, core interaction.
   - How hybrid inference is used: three privacy modes, which tasks run on-device and which in the cloud, `inferenceSource` badges.
   - Supported platform: desktop Chrome 139 or later; how to enable and download the on-device model; what happens without it.
   - Setup: create Firebase project, enable Firebase AI Logic with the Gemini Developer API, register web app, App Check with reCAPTCHA Enterprise, debug token for local development, Google sign-in, Firestore, copy `.env.example`.
   - Run locally, emulators, tests, build, deploy (`firebase deploy --only hosting,firestore:rules,firestore:indexes`).
   - Architecture overview matching spec §12.
   - Privacy summary.
   - Known limitations, stated honestly (from T02, T19, T20, T21 results).
   - Licence: GPL-3.0-or-later and why (WebGazer).
2. `THIRD_PARTY_NOTICES.md` complete and current, including the MediaPipe model file.
3. `docs/setup/judges.md`: fastest path for a judge — open hosted URL, sign in, try essentials, allow cloud predictions if no on-device model.
4. Hosting headers: camera and microphone permissions policy allowing self.

## Acceptance criteria

- [ ] A fresh clone following only the README reaches a running app against a new Firebase project (dry run noted in PR).
- [ ] GitHub detects the licence (shown in repository About section after push).
- [ ] Hosted URL works in desktop Chrome after your deploy.

## Out of scope

Pushing or deploying on your behalf.
