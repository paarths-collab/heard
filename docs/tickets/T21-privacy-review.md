# T21 — Security and privacy review

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude | T09, T10, T14 | Build | `t21-privacy-review` |

## Goal

Independent check that the product keeps its privacy promises and has no security holes before the public submission.

## Read first

- `docs/SPEC.md` §1 safety rule, §7 (Audio privacy), §9, §13, §16, amendment A1
- `AGENTS.md` product safety rules

## Scope

Read the whole repository. Write `docs/testing/privacy-review.md`. Small fixes allowed in their own commits; larger issues become new tickets.

## Checklist

1. Every Firebase AI call goes through the consent gate; Private mode cannot reach the cloud (code paths and tests).
2. Audio only sent with cloud audio consent; blobs deleted on every path; nothing persisted.
3. No transcripts, audio, video or prompts in Firestore, logs, evaluation store or analytics.
4. Speech for AI output only after confirmed selection (search every `speak` call site).
5. Security Rules: walk through every collection; rules tests cover denied cases.
6. Pairing tokens: random source, length, expiry, single use, fragment removed from URL.
7. No secrets, debug tokens or real personal data in the repository or git history.
8. App Check initialised before Firebase AI and Firestore calls.
9. Microphone and camera released on stop, page hide and mode switch.
10. Dependencies: licences listed; no unexpected network calls from third-party code (check DevTools network tab during a session).

## Acceptance criteria

- [ ] `docs/testing/privacy-review.md` lists each item as pass, fixed or open, with file references.
- [ ] Spec tests 11 (Private never sends) and L (no unselected speech) verified.

## Out of scope

Feature work.
