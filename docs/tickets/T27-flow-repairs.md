# T27 — Repair and verify mapped user flows

User request: address the 31 mapped patient/family flows. Work through confirmed failures and continue verification; a missing physical/multi-user test must not be called broken or passed.

Scope: src/communication/speech/**, src/storage/**, src/firebase/AccountSession.tsx and its tests, src/ai/**, src/listening/**, src/app/screens/Home/**, src/app/screens/Settings/**, src/app/components/StatePanel.tsx, docs/testing/**, docs/reports/T27.md, .userflow/**, userflow-tests/**. Preserve account/consent isolation and selection-only speech. No remote writes, contracts changes, commits or publishing.

Acceptance: guest access timings survive same-tab reload without persisting sensitive history/consent; library paging/navigation verified; AI setup reachable and generation/retry bounded; actual emulator rules tests run where supported; report each of the 31 goals with evidence and remaining physical/environment limits.
