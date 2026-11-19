# T00 — Repository scaffold

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | none | Build | `t00-scaffold` |

## Goal

An empty but complete project skeleton every other ticket builds on, with all known dependencies installed so parallel tickets do not fight over `package.json`.

## Read first

- `AGENTS.md`
- `docs/SPEC.md` §12 (architecture), §14 (licensing), amendments A1, A4, A6

## Scope

Whole repository root. Do not create application logic.

## Requirements

1. The repository is already initialised by the orchestrator. Extend `.gitignore` (keep existing lines, including `.agents/`): `node_modules`, `dist`, `.env*` except `.env.example`, `.firebase/`, `*-debug.log`, `coverage`.
   ESLint, Prettier and TypeScript must ignore `scripts/agents/**` and `spikes/**`.
2. Vite + React 18 + TypeScript (strict, `noUncheckedIndexedAccess`).
3. Scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `test`, `test:watch`, `emulators` (Firestore + Auth emulators).
4. ESLint (typescript-eslint, react-hooks, jsx-a11y) and Prettier.
5. Vitest with jsdom and Testing Library. One passing sample test.
6. Install now (runtime): `firebase`, `react-router-dom`, `idb`, `zod`, `qrcode`, `@mediapipe/tasks-vision`, `webgazer`.
   Install now (dev): `vite-plugin-pwa`, `fake-indexeddb`, `@firebase/rules-unit-testing`, `firebase-tools`.
7. Folders from spec §12, each with an `index.ts` placeholder: `src/app`, `src/accessibility`, `src/communication`, `src/listening`, `src/ai`, `src/firebase`, `src/storage`, `src/evaluation`, plus `src/contracts`, `public/mediapipe`, `tests`, `docs/eval`, `docs/spikes`, `docs/testing`. **No `functions/` folder** (A1).
8. Routing with `react-router-dom`. One placeholder screen component per route, each in its own folder under `src/app/screens/`:
   `/setup` Setup, `/` Home, `/keyboard` Keyboard, `/phrases` PhraseLibrary, `/caregiver` Caregiver, `/settings` Settings, `/ai` AIDashboard, `/pair` Pair, `/calibrate/:method` Calibrate.
9. `src/app/theme/tokens.css`: high-contrast dark theme as default, light theme alternative, CSS custom properties for colours, spacing, tile size (`--tile-min: 120px`), font sizes, focus ring, dwell progress colour.
10. `src/app/services/ServicesProvider.tsx`: empty React context to be filled by later tickets.
11. `src/accessibility/registry.ts`: empty exported array `inputAdapters` to be filled by later tickets.
12. Firebase files: `firebase.json` (Hosting serves `dist` with SPA rewrite; Firestore and Auth emulators), `firestore.rules` (deny all for now), `firestore.indexes.json`, `.firebaserc` with `YOUR_PROJECT_ID`.
13. `.env.example`:
    `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, `VITE_APPCHECK_DEBUG=true`, `VITE_USE_EMULATORS=false`, `VITE_CLOUD_MODEL=gemini-4-hydrogen`.
14. Licence: full GPLv3 text in `LICENSE` (from https://www.gnu.org/licenses/gpl-3.0.txt), `"license": "GPL-3.0-or-later"` in `package.json`, `THIRD_PARTY_NOTICES.md` listing every installed package with its licence.
15. `README.md` skeleton: title placeholder `[PRODUCT_NAME]`, one-line description, "Setup" and "Development" headings with the commands above.
16. GitHub Actions workflow running typecheck, lint, test, build on push and PR.

## Acceptance criteria

- [ ] `npm install` then `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` all pass.
- [ ] `npm run dev` shows a placeholder for every route.
- [ ] `LICENSE` contains full GPLv3 text; `package.json` licence is `GPL-3.0-or-later`.
- [ ] `THIRD_PARTY_NOTICES.md` lists every dependency and its licence; `webgazer` listed as GPL-3.0-or-later.
- [ ] No secrets committed.

## Out of scope

Any real screen, service or Firebase call.
