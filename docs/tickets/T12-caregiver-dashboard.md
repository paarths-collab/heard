# T12 — Caregiver dashboard

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T09 | Build | `t12-caregiver-dashboard` |

## Goal

A phone-friendly page where a paired caregiver manages shortcut phrases that sync to the Communicator's laptop.

## Read first

- `docs/SPEC.md` §6, §11, amendments A1, A8

## Scope

`src/app/screens/Caregiver/**`.

## Requirements

1. Ordinary touch and mouse UI (the caregiver is not the hands-free user). Responsive from 360 px wide.
2. Requires Google sign-in. Lists profiles the caregiver actively manages (collection-group query on `caregiverUid`). Empty state explains how to pair.
3. Phrase list grouped by category, with code, text, pinned flag.
4. Create and edit: code (optional, validated `^q[0-9]{1,2}$`, unique — show a clear error if taken), text, category, pinned.
5. Pinned phrases: warn when more than four are pinned (Home shows four).
6. Reorder with Up and Down buttons (no drag needed).
7. Delete with confirmation.
8. Sync status: "Saved" after server acknowledgement, "Waiting for connection" when offline (Firestore pending writes).
9. Caregiver cannot see transcripts, history or AI output (nothing to show; do not add it).

## Acceptance criteria

- [ ] Spec test B: create `q5` on a phone-sized browser; it appears on the Communicator device within a few seconds (manual, note in PR).
- [ ] Duplicate code rejected with a clear message.
- [ ] Revoked caregiver sees an access-removed message and cannot edit.
- [ ] Component tests with the phrase repo faked.

## Out of scope

Pairing (T09). Editing Communicator settings remotely.
