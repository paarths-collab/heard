# T09 — Security rules and caregiver pairing

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T06 | Build | `t09-rules-pairing` |

## Goal

Firestore Security Rules enforcing roles, and the no-Cloud-Functions pairing flow from amendment A1.

## Read first

- `docs/SPEC.md` amendments A1, A8, A9; §6, §11, §13

## Scope

`firestore.rules`, `firestore.indexes.json`, `tests/rules/**`, `src/firebase/pairing/**`, `src/app/screens/Pair/**`.

## Requirements

1. Rules:
   - `profiles/{profileId}`: owner reads and writes; active caregiver reads.
   - `profiles/{profileId}/caregivers/{uid}`: owner reads, updates `status`, deletes. Caregiver reads own document. Create only by the claiming caregiver through the invite check below. Document includes `caregiverUid` field for collection-group queries.
   - `profiles/{profileId}/phrases/{phraseId}`: owner and active caregivers read and write. Validate fields, `code` matches `^q[0-9]{1,2}$` and equals the document ID when present, `text` 1–200 characters, category in the allowed set.
   - `profiles/{profileId}/invites/{token}`: owner creates, reads, deletes. Update only setting `usedBy` from `null` to the caller's UID, before `expiresAt`, in the same batch that creates the caller's caregiver document (`getAfter`/`existsAfter`).
   - Everything else denied.
2. Collection-group index on `caregivers.caregiverUid` so a caregiver can list profiles they manage.
3. Communicator side components (rendered later in Settings by T16):
   - `AddCaregiver`: creates invite with 32 random bytes base64url token, 10-minute expiry, shows QR code (`qrcode` package) and link `/pair#<profileId>.<token>`, countdown, cancel (deletes invite).
   - `CaregiverList`: active caregivers with Revoke.
4. Pair screen `/pair`: read fragment, Google sign-in, commit claim batch, clear states for success, expired, already used, invalid, signed in as profile owner.
5. Remove the fragment from the URL after reading it.

## Acceptance criteria

- [ ] Rules tests on the emulator with `@firebase/rules-unit-testing`, allowed and denied cases: owner, active caregiver, revoked caregiver, stranger, expired invite, reused invite, invite claimed for someone else, code not matching document ID.
- [ ] End-to-end on emulator: owner creates invite, second account claims it, edits a phrase, owner revokes, edit then fails.
- [ ] No Cloud Functions anywhere.

## Out of scope

Caregiver phrase editor (T12).
