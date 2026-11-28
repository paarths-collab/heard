# T25 — Next.js migration

User-requested migration of the existing communication app to Next.js.

## Scope

Next.js app entry and configuration, package scripts and lockfile, TypeScript and test configuration, browser environment configuration, PWA build and preview, Firebase Hosting output, migration-related compatibility changes, setup documentation and dependency notices.

## Acceptance criteria

- Next.js serves and builds all existing routes, including direct navigation.
- Browser services initialize on the client and retain account isolation and consent gates.
- Existing local Firebase configuration remains usable.
- Static output includes an installable manifest and offline assets.
- Typecheck, lint and existing regression tests pass.
- Record real-device and offline checks still requiring manual verification.
