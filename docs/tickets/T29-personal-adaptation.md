# T29 — Patient-controlled personal adaptation

User request: show the assistant adapting to the communicator's wording, preferences and routines.

Scope: `src/contracts/storage.ts` (explicit permission to add an optional local communication profile), `src/contracts/ai.ts` (selection-count badge metadata only), `src/storage/**`, `src/communication/predict/**`, `src/communication/keyboard/session.ts` (save confirmed reply context), `src/app/screens/Settings/**`, `src/app/screens/Home/replies/**`, `src/app/screens/Keyboard/**`, `src/app/components/SourceBadge/**`, `src/ai/**`, `docs/SPEC.md`, `docs/tickets/README.md`, this ticket and `docs/reports/T29.md`, `docs/testing/personalization.md`. Preserve all unrelated work. No commits, publishing, new dependencies or remote settings changes.

Acceptance:

- Relevant confirmed selections return as transparently labelled local retrieval, with selection counts, without waiting for AI. Keep room for alternative AI replies.
- Patient can choose a reply style and review/confirm a helper-entered preference or routine. Notes have explicit relevance cues; never infer permanent preferences from a family utterance or an unselected suggestion.
- Notes/style/history remain account-isolated. Guest personalization is session-only. Review/remove notes and reset style through registered controls.
- Profile data reaches cloud AI only with separate explicit permission as well as ordinary cloud-text consent; revocation takes effect before dispatch. Private mode remains local. No Firestore profile/history/transcript writes.
- Current question overrides past habits; test the explicitly unavailable-choice case. Do not claim a simple relevance filter understands all contradictions.
- Typed and spoken question paths both support assisted reply writing.
- Add meaningful privacy, ranking, prompt and selection-flow regressions; run all project checks. Record real model and device checks separately from mocks, including cloud blockers.
