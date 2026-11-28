# Agent rules

Read by Codex and Claude Code. Applies to every ticket.

## Sources of truth

1. `docs/SPEC.md` — product specification. Amendments at the top override the original sections.
2. `docs/tickets/README.md` and `scripts/agents/tickets.json` — ticket board, owners, dependencies.
3. Your ticket file in `docs/tickets/`.

Work on one ticket at a time. Do only what it asks.

## Scope discipline

- Touch only the files and folders listed under **Scope** in your ticket.
- `src/contracts/` is shared. Do not change it unless your ticket says so. If you need a contract change, stop and write "Needs contract change: ..." in your PR description.
- Do not reformat or refactor files outside your scope.

## Stack

- React 19, TypeScript (strict), Next.js (App Router, static export), npm, Node 24 LTS.
- Vitest and Testing Library for tests.
- Firebase JS SDK, modular API only (`firebase/app`, `firebase/ai`, `firebase/firestore`, `firebase/auth`, `firebase/app-check`).
- `idb` for IndexedDB.
- Plain CSS modules with tokens from `src/app/theme/`. No CSS framework.

## Commands

All must pass before a PR:

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run build
```

## Branches, commits and reports

- The orchestrator (`scripts/agents/orchestrate.mjs`) gives each ticket its own git worktree and branch `tNN-short-name`, commits with the configured identity, and merges.
- **Never run `git commit`, `git push`, `git merge`, `git rebase` or `git checkout`, and never open pull requests**, unless the person running you asks for it.
- Runs are unattended. Never ask questions. If something is ambiguous, choose the option most consistent with the spec and record it.
- Always write `docs/reports/TNN.md`: summary of changes; every acceptance criterion marked done, not done, or needs manual check with the reason; decisions made; anything you could not verify (on-device model, offline behaviour, real camera or microphone); follow-ups.
- State plainly anything you could not verify. Never claim a manual check passed.

## Product safety rules (never break)

- Speech output for an AI suggestion happens only after `SelectionController` confirms a selection. Never speak because generation finished.
- Only `src/ai/` calls Firebase AI Logic. Every call goes through the consent gate there. Private mode never sends text or audio to the cloud.
- Never store audio, camera frames or conversation transcripts in Firestore or any cloud service.
- Essential phrases, shortcut codes and the keyboard must work with no network and no AI model.
- Learn only from replies the user actually selected, never from suggestions merely shown.

## Secrets

- Never commit `.env*` files (except `.env.example`), App Check debug tokens or service-account keys.
- Firebase web config comes from `NEXT_PUBLIC_` environment variables listed in `.env.example`.

## Licence

- Project licence: GPL-3.0-or-later.
- New dependency: check its licence is GPL-compatible (MIT, BSD, ISC, Apache-2.0, GPL). Add it to `THIRD_PARTY_NOTICES.md` in the same PR.

## Accessibility UI rules

- Communication tiles at least 120 px in their smaller dimension.
- High-contrast tokens from `src/app/theme/`.
- No layout shift while a selection is in progress.
- Every selectable element registers with `SelectionController`; no element is reachable only by mouse click.

## Tests

- Unit tests for all pure logic.
- No real network in tests. Mock `src/ai/` and Firebase.
- Firestore Security Rules tests run against the Firebase emulator.
