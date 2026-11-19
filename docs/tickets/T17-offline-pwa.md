# T17 — Service worker and offline

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T08 | Build | `t17-offline-pwa` |

## Goal

The app loads and works for essential communication after a reload with no network.

## Read first

- `docs/SPEC.md` §10, amendment A4

## Scope

`vite.config.ts` (PWA plugin section), `public/mediapipe/**`, `src/app/pwa/**`, `docs/testing/offline.md`.

## Requirements

1. `vite-plugin-pwa` with `generateSW`.
2. Precache app shell, fonts, icons, the WebGazer bundle (bundled by Vite), and MediaPipe files self-hosted in `public/mediapipe/` (Tasks Vision WASM files and the Face Landmarker `.task` model). Check and record the model file's licence in `THIRD_PARTY_NOTICES.md`.
3. `navigateFallback` to `index.html` for SPA routes.
4. No runtime caching of `*.googleapis.com`, `*.firebaseio.com`, Firebase AI Logic or App Check requests.
5. Update flow: when a new version is ready, show a small "Update available" control; never reload automatically during a conversation.
6. Web app manifest (name placeholder, icons, `display: standalone`).
7. `docs/testing/offline.md`: step-by-step manual test matching spec §10 offline AI test and offline speech test, plus: reload offline, Home renders cached phrases, a pinned phrase speaks with a verified local voice.

## Acceptance criteria

- [ ] Production build, load once online, go offline in DevTools, reload: Home renders and a cached phrase speaks (spec test J). Note result in PR.
- [ ] Firebase and AI requests are not served from the service worker cache.

## Out of scope

Offline AI behaviour itself (decided by T02 results).
