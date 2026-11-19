# T06 — Firebase init, Auth, App Check, Firestore, phrases

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T01 | Build | `t06-firebase-core` |

## Goal

Firebase wiring shared by everything else: app init, App Check, Google sign-in, offline-capable Firestore, profile bootstrap and the phrase repository.

## Read first

- `docs/SPEC.md` §6, §11, §13, amendments A8, A9, A10
- `src/contracts/phrase.ts`, `src/contracts/storage.ts`

## Scope

`src/firebase/**` (except `src/firebase/pairing/`, owned by T09), `src/app/services/ServicesProvider.tsx` (one-line registration).

## Requirements

1. `initializeApp` from `VITE_FIREBASE_*` variables. Clear error screen if config is missing.
2. App Check initialised before any other Firebase call: reCAPTCHA Enterprise provider; debug token when `VITE_APPCHECK_DEBUG=true` (token printed to console, never committed). Export a promise other modules can await.
3. Auth: Google sign-in (popup), local persistence so the session survives reloads and offline. Hooks `useAuth()`.
4. Firestore: `initializeFirestore` with `persistentLocalCache` and `persistentMultipleTabManager` (A10). Connect to emulators when `VITE_USE_EMULATORS=true`.
5. Profile bootstrap (A9): first sign-in on the Communicator device creates `profiles/{profileId}` with `ownerUid`, `displayName`, `nameAliases`, `language: "en"`, `createdAt`. Store `profileId` in local preferences. Seed phrases q1–q4 from spec §6 plus "Yes", "No" as pinned essentials.
6. `PhraseRepo` implementation:
   - Live subscription with `onSnapshot` (served from cache when offline).
   - Phrases with a code stored at `phrases/{code}`; without a code, ID prefixed `p_` (A8).
   - `renameCode` as a batch (delete old, create new).
   - Validate codes with `PHRASE_CODE_PATTERN`.
   - Sets `updatedAt` (server timestamp) and `updatedBy`.
7. Hooks: `useProfile()`, `usePhrases()`.
8. Do **not** initialise Firebase AI Logic here (T10 owns it). Export the `FirebaseApp` instance for T10.

## Acceptance criteria

- [ ] Unit tests with Firebase mocked for phrase ID rules and code rename batch.
- [ ] Against the emulator: sign in, profile created with seeded phrases, phrases render from cache after going offline and reloading (note manual steps in PR).
- [ ] No Firebase config values committed.

## Out of scope

Security Rules and pairing (T09). Caregiver UI (T12).
