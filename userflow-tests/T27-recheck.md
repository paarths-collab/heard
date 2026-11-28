# T27 regression protocols

These are manual CUA/browser protocols, not an executable E2E runner. Use the rebuilt app and local Firebase emulators for writes; do not use production accounts/data. Run results belong in .userflow/runs/ and flows.yaml. A software or emulator pass does not replace physical acceptance.

## F02 — guest timing and privacy

1. Begin on guest Home. Settings → Access → Dwell time. Set 800 ms using Decrease (respect the controller's activation cooldown).
2. Reload that tab. Expect 800 ms, not 1500 ms.
3. In a fresh guest session expect safe defaults. Confirm the timing store contains only the four approved timing fields; never persist names, selected replies or cloud consent through it.
4. Run src/storage/__tests__/guest.test.ts and src/firebase/__tests__/AccountSession.test.tsx for malformed/blocked storage and account lifetime regressions.

## P10 — library

1. Home → Phrase Library. Essentials has at least six seeded phrases.
2. Next must show Page 2 of 2 and Yes/No; Previous must return to the first four.
3. Scroll to Home and select it. Expect the Home heading and board. No sticky header should cover selectable tiles.

## P05/P06/F04 — actual local AI

1. Home should show AI readiness and AI settings. Follow AI settings; prepare the local model if needed. Private mode stays private.
2. Home → Enter a question. Helper types “Would you like tea or water?” → Get replies.
3. Expect actual device AI choices or a clear recoverable state. Generation alone must not speak or learn a reply.
4. Different replies must produce a fresh request. Correct question → replace with “Would you like me to bring your book?” → Get replies. Expect the new wording and relevant choices.
5. For the deadline/late-response branch run RepliesSlot.test.tsx. Do not call a mocked timeout test a live cloud-failure pass.

## F06/F07/F08/F09/F11 — two local accounts

1. Owner signs in through Auth emulator; Settings → Caregivers → Add caregiver → Create invitation.
2. Open invitation on a separate local origin/profile with a different fictitious account. Accept; open caregiver dashboard.
3. Add phrase, edit wording/code, and verify on owner's Phrase Library. Reload the patient tab and confirm persistence.
4. Upload a bundled nonpersonal image; verify the patient's tile image actually loaded. Replace; verify the changed image. Remove; verify no image remains.
5. Owner → Active caregivers → Revoke the test caregiver. Its dashboard must lose access. Test attempted unauthorized writes with emulator rule tests.
6. Phrase deletion/history clearing remain separate acceptance steps; do not infer them from create/edit/revoke.

## P03/P04 — required physical check

1. Start conversation once. A family member speaks naturally after the listening indicator appears. Verify the first word is retained.
2. Expect transcript and real AI choices. Patient selects using the intended access method; a person confirms audible output.
3. Verify microphone pauses during playback, resumes, and captures a second question without Record next question.
4. Stop conversation; verify capture stops. Test silence/restart, denied microphone, tracking loss and slow inference separately.

F13 is missing: these steps use the board device microphone. A caregiver phone does not currently supply live audio to the board.
