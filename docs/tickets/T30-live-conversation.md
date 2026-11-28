# T30 — App Check and a real laptop conversation

User request: fix Firebase App Check and verify family speech → real AI reply suggestions → patient selection → audible speech on this laptop. Follow-up: include an optional starting vocabulary/preferences setup in the demo, continuing to learn only from confirmed patient choices.

Scope: `src/firebase/client.ts`, `src/firebase/__tests__/client.test.ts`, `src/ai/**`, `src/listening/**`, `src/app/screens/Home/replies/**`, `src/app/screens/Settings/**`, `src/app/screens/Setup/**`, `src/app/components/StatePanel.tsx`, `src/app/components/StatePanel/**`, `docs/tickets/README.md`, this ticket, `docs/reports/T30.md`, `docs/testing/**`, `.env.example`, `src/config/**`. No shared contract changes, commits, deployment, security-rule changes or disabling production App Check. Preserve unrelated work.

Acceptance:

- Diagnose the actual App Check rejection, verify the configured app/project/provider and resolve authorized local-development registration without exposing tokens in source, logs shown to chat, or reports.
- Prepare any security-sensitive remote change concretely for required action-time approval. Do not weaken enforcement to obtain a passing demo.
- Verify a real cloud text request and a real microphone transcription separately, then the continuous conversation loop including a second question, selection-only speech and microphone pause/resume. Record model/route, latency and exact observed failures; physical speech and audibility require human participation.
- Implement useful fail-fast/error recovery when evidence justifies it; retain Private mode's no-upload guarantee and all consent gates.
- Add an optional accessible starter path for confirmed preferred wording/style/notes; do not fake past usage counts or turn on cloud consent as a side effect.
- Run checks for changed code and report what is verified, blocked or still requires manual input.
