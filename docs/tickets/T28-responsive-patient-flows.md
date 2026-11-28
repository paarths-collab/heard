# T28 — Patient screen frames and remaining flow verification

User request: complete the remaining 16 mapped flows and make phone/tablet/iPad/laptop patient use possible without scrolling.

Scope: src/app/components/**, src/app/layout/**, src/app/screens/**, src/app/App.tsx, src/app/theme/**, src/app/pwa/**, src/listening/**, src/storage/**, src/firebase/__tests__/**, src/firebase/client.ts (demo-emulator initialization only), src/communication/**, scripts/preview*.mjs, scripts/build-offline.mjs, docs/SPEC.md, docs/testing/**, docs/reports/T28.md, docs/tickets/T28-responsive-patient-flows.md, .userflow/**, userflow-tests/**. No contracts, Firebase rules or remote writes in this ticket. Preserve existing unrelated work. No commits or publishing.

Acceptance: patient Home, conversation/replies, keyboard and phrase library offer all choices through registered paging/navigation; visible targets remain at least 120px; no patient page scrolling at supported phone portrait/landscape, tablet and laptop viewports; resize during dwell does not move an active target; preserve question across patient routes; run project checks; record evidence and honest status for every remaining goal. Actual human speech/camera accuracy, production OAuth/cloud setup and physical phone network limitations must not be labelled passed from mocks.

Remote phone microphone requires its own transport/security ticket; do not treat existing caregiver phrase sync as audio transport.
