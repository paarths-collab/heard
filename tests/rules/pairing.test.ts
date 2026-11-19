// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import {
  cancelInvite,
  claimInvite,
  createInvite,
  generateToken,
  revokeCaregiver,
} from "../../src/firebase/pairing/invites";

const owner = "owner";
const caregiver = "caregiver";
const stranger = "stranger";
const profile = {
  ownerUid: owner,
  displayName: "Example",
  language: "en",
  nameAliases: [],
  createdAt: serverTimestamp(),
};
function phrase(uid: string) {
  return {
    code: "q1",
    text: "Hello",
    pinned: true,
    category: "social",
    displayOrder: 0,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
}

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)(
  "profile and pairing rules",
  () => {
    let env: RulesTestEnvironment;
    let ownerDb: Firestore,
      memberDb: Firestore,
      strangerDb: Firestore,
      guestDb: Firestore;
    beforeAll(async () => {
      env = await initializeTestEnvironment({
        projectId: "demo-t09-pairing-tests",
        firestore: { rules: readFileSync("firestore.rules", "utf8") },
      });
      function client(uid?: string) {
        const ctx = uid
          ? env.authenticatedContext(uid)
          : env.unauthenticatedContext();
        // The test library supplies a compat instance; modular references expose the modular client.
        return doc(ctx.firestore(), "profiles/test").firestore;
      }
      ownerDb = client(owner);
      memberDb = client(caregiver);
      strangerDb = client(stranger);
      guestDb = client();
    });
    beforeEach(async () => {
      await env.clearFirestore();
      await setDoc(doc(ownerDb, "profiles", owner), profile);
    });
    afterAll(async () => {
      await env?.cleanup();
    });

    const profileRef = (db: Firestore) => doc(db, "profiles", owner);
    const memberRef = (db: Firestore, uid = caregiver) =>
      doc(profileRef(db), "caregivers", uid);
    const phraseRef = (db: Firestore, id = "q1") =>
      doc(profileRef(db), "phrases", id);
    const inviteRef = (db: Firestore, token: string) =>
      doc(profileRef(db), "invites", token);
    async function pair() {
      const link = await createInvite(ownerDb, owner);
      await assertSucceeds(claimInvite(memberDb, link, caregiver));
      return link;
    }

    it("supports the owner bootstrap transaction with seed phrases", async () => {
      await deleteDoc(profileRef(ownerDb));
      await assertSucceeds(
        runTransaction(ownerDb, async (txn) => {
          expect((await txn.get(profileRef(ownerDb))).exists()).toBe(false);
          txn.set(profileRef(ownerDb), profile);
          txn.set(phraseRef(ownerDb), phrase(owner));
        }),
      );
      await assertSucceeds(
        updateDoc(profileRef(ownerDb), { displayName: "New name" }),
      );
      await assertFails(updateDoc(profileRef(ownerDb), { ownerUid: stranger }));
      await assertFails(
        setDoc(profileRef(strangerDb), { ...profile, ownerUid: stranger }),
      );
    });

    it("pairs, edits a phrase and loses access immediately upon status revocation", async () => {
      const link = await pair();
      expect(
        (await getDocFromServer(inviteRef(ownerDb, link.token))).data()?.usedBy,
      ).toBe(caregiver);
      await assertSucceeds(getDocFromServer(profileRef(memberDb)));
      await assertSucceeds(setDoc(phraseRef(memberDb), phrase(caregiver)));
      await assertSucceeds(
        updateDoc(phraseRef(memberDb), {
          text: "Hi",
          updatedAt: serverTimestamp(),
        }),
      );
      expect((await getDocFromServer(phraseRef(ownerDb))).data()?.text).toBe(
        "Hi",
      );
      await assertSucceeds(
        updateDoc(memberRef(ownerDb), { status: "revoked" }),
      );
      await assertSucceeds(getDocFromServer(memberRef(memberDb)));
      await assertFails(
        updateDoc(phraseRef(memberDb), {
          text: "Again",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(getDocFromServer(phraseRef(memberDb)));
      await assertFails(getDocFromServer(profileRef(memberDb)));
      await assertFails(updateDoc(memberRef(memberDb), { status: "active" }));
      await assertFails(deleteDoc(phraseRef(memberDb)));
    });

    it("limits primary documents, invites and membership management by role", async () => {
      const link = await pair();
      for (const db of [strangerDb, guestDb]) {
        await assertFails(getDocFromServer(profileRef(db)));
        await assertFails(getDocFromServer(memberRef(db)));
        await assertFails(getDocFromServer(phraseRef(db)));
        await assertFails(setDoc(phraseRef(db), phrase(stranger)));
      }
      for (const db of [memberDb, strangerDb, guestDb]) {
        await assertFails(getDocFromServer(inviteRef(db, link.token)));
        await assertFails(
          getDocsFromServer(collection(profileRef(db), "invites")),
        );
        await assertFails(deleteDoc(inviteRef(db, link.token)));
        await assertFails(createInvite(db, owner));
        await assertFails(updateDoc(profileRef(db), { displayName: "Change" }));
        await assertFails(deleteDoc(memberRef(db)));
      }
      await assertSucceeds(
        getDocsFromServer(collection(profileRef(ownerDb), "caregivers")),
      );
      await assertFails(
        updateDoc(memberRef(ownerDb), { caregiverUid: stranger }),
      );
      await assertFails(updateDoc(memberRef(ownerDb), { status: "unknown" }));
      await assertFails(
        setDoc(doc(profileRef(ownerDb), "history/private"), {
          text: "private",
        }),
      );
    });

    it("lists just the caller’s collection-group memberships", async () => {
      await pair();
      const group = collectionGroup(memberDb, "caregivers");
      const mine = await assertSucceeds(
        getDocsFromServer(query(group, where("caregiverUid", "==", caregiver))),
      );
      expect(mine.docs.map((d) => d.ref.parent.parent?.id)).toEqual([owner]);
      await assertFails(getDocsFromServer(group));
      await assertFails(
        getDocsFromServer(query(group, where("caregiverUid", "==", stranger))),
      );
    });

    it("rejects expired, canceled and nonexistent invitations", async () => {
      const link = await createInvite(ownerDb, owner);
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(
          doc(ctx.firestore(), "profiles", owner, "invites", link.token),
          { expiresAt: Timestamp.fromMillis(Date.now() - 1) },
        );
      });
      await assertFails(claimInvite(memberDb, link, caregiver));
      await assertSucceeds(cancelInvite(ownerDb, link));
      await assertFails(claimInvite(memberDb, link, caregiver));
      expect((await getDocFromServer(memberRef(ownerDb))).exists()).toBe(false);
    });

    it("only one concurrent claimant succeeds and deletion cannot reopen the link", async () => {
      const link = await createInvite(ownerDb, owner);
      const results = await Promise.allSettled([
        claimInvite(memberDb, link, caregiver),
        claimInvite(strangerDb, link, stranger),
      ]);
      expect(
        results.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      const winner = (
        await getDocFromServer(inviteRef(ownerDb, link.token))
      ).get("usedBy") as string;
      const db = winner === caregiver ? memberDb : strangerDb;
      await assertSucceeds(revokeCaregiver(ownerDb, owner, winner));
      await assertFails(setDoc(phraseRef(db), phrase(winner)));
      await assertFails(claimInvite(db, link, winner));
      await assertSucceeds(
        claimInvite(db, await createInvite(ownerDb, owner), winner),
      );
    });

    it("requires both matching claim writes by the same caregiver", async () => {
      const link = await createInvite(ownerDb, owner);
      const other = await createInvite(ownerDb, owner);
      const data = {
        caregiverUid: caregiver,
        invitedAt: serverTimestamp(),
        inviteToken: link.token,
        status: "active",
      };
      const update = { usedBy: caregiver, usedAt: serverTimestamp() };
      await assertFails(setDoc(memberRef(memberDb), data));
      await assertFails(updateDoc(inviteRef(memberDb, link.token), update));
      await assertFails(claimInvite(strangerDb, link, caregiver));
      await assertFails(claimInvite(ownerDb, link, owner));
      await assertFails(claimInvite(guestDb, link, caregiver));
      for (const [token, extra] of [
        [other.token, {}],
        [link.token, { createdBy: caregiver }],
      ] as const) {
        const batch = writeBatch(memberDb);
        batch.set(memberRef(memberDb), data);
        batch.update(inviteRef(memberDb, token), { ...update, ...extra });
        await assertFails(batch.commit());
      }
      expect(
        (await getDocFromServer(inviteRef(ownerDb, link.token))).get("usedBy"),
      ).toBeNull();
    });

    it("limits invite lifetime and metadata at creation", async () => {
      const ref = inviteRef(ownerDb, generateToken());
      const fields = {
        createdBy: owner,
        createdAt: serverTimestamp(),
        usedBy: null,
        expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
      };
      for (const patch of [
        { createdBy: stranger },
        { usedBy: stranger },
        { usedAt: serverTimestamp() },
        { expiresAt: Timestamp.fromMillis(Date.now() + 11 * 60_000) },
        { expiresAt: Timestamp.fromMillis(0) },
      ])
        await assertFails(setDoc(ref, { ...fields, ...patch }));
      await assertFails(setDoc(inviteRef(ownerDb, "short"), fields));
    });

    it("checks phrase IDs, fields, timestamps and authors for every writer", async () => {
      await pair();
      for (const [db, uid] of [
        [ownerDb, owner],
        [memberDb, caregiver],
      ] as const) {
        const fields = phrase(uid);
        for (const patch of [
          { code: "q2" },
          { text: "" },
          { text: "a".repeat(201) },
          { category: "other" },
          { pinned: 1 },
          { displayOrder: "1" },
          { updatedBy: stranger },
          { updatedAt: 123 },
          { extra: true },
        ])
          await assertFails(setDoc(phraseRef(db), { ...fields, ...patch }));
        await assertFails(
          setDoc(phraseRef(db, "q123"), { ...fields, code: "q123" }),
        );
        const uncoded: Partial<typeof fields> = { ...fields };
        delete uncoded.code;
        await assertFails(setDoc(phraseRef(db), uncoded));
        await assertSucceeds(
          setDoc(phraseRef(db, "p_example"), {
            ...uncoded,
            text: "a".repeat(200),
          }),
        );
        await assertSucceeds(deleteDoc(phraseRef(db, "p_example")));
      }
    });
  },
);
