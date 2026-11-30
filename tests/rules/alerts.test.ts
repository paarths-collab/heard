// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Auth } from "firebase/auth";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import { claimInvite, createInvite } from "../../src/firebase/pairing/invites";
import { FirestoreHelpAlerts } from "../../src/firebase/alerts";

const owner = "owner";
const caregiver = "caregiver";
const stranger = "stranger";

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)("help alert rules", () => {
  let env: RulesTestEnvironment;
  let ownerDb: Firestore, memberDb: Firestore, strangerDb: Firestore;
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: "demo-help-alert-tests",
      firestore: { rules: readFileSync("firestore.rules", "utf8") },
    });
    const client = (uid: string) =>
      doc(env.authenticatedContext(uid).firestore(), "profiles/test").firestore;
    ownerDb = client(owner);
    memberDb = client(caregiver);
    strangerDb = client(stranger);
  });
  beforeEach(async () => {
    await env.clearFirestore();
    await setDoc(doc(ownerDb, "profiles", owner), {
      ownerUid: owner,
      displayName: "Example",
      language: "en",
      nameAliases: [],
      createdAt: serverTimestamp(),
    });
  });
  afterAll(async () => {
    await env?.cleanup();
  });

  const alertRef = (db: Firestore, id = "help") =>
    doc(db, "profiles", owner, "alerts", id);
  const raise = (db: Firestore) =>
    setDoc(alertRef(db), { status: "active", raisedAt: serverTimestamp() });
  const acknowledge = (db: Firestore, uid: string) =>
    updateDoc(alertRef(db), {
      status: "acknowledged",
      acknowledgedBy: uid,
      acknowledgedAt: serverTimestamp(),
    });

  it("lets the owner raise and re-raise an alert holding no message text", async () => {
    await assertSucceeds(raise(ownerDb));
    await assertSucceeds(raise(ownerDb));
    await assertFails(
      setDoc(alertRef(ownerDb), {
        status: "active",
        raisedAt: serverTimestamp(),
        text: "I need help.",
      }),
    );
    await assertFails(
      setDoc(alertRef(ownerDb, "other"), { status: "active", raisedAt: serverTimestamp() }),
    );
  });

  it("lets only an active caregiver read and acknowledge, as themselves", async () => {
    await raise(ownerDb);
    await assertFails(getDocFromServer(alertRef(memberDb)));
    await assertFails(raise(memberDb));

    const link = await createInvite(ownerDb, owner);
    await assertSucceeds(claimInvite(memberDb, link, caregiver));
    await assertSucceeds(getDocFromServer(alertRef(memberDb)));
    await assertFails(raise(memberDb));
    await assertFails(acknowledge(memberDb, stranger));
    await assertSucceeds(acknowledge(memberDb, caregiver));
    await assertFails(acknowledge(memberDb, caregiver));

    await assertFails(getDocFromServer(alertRef(strangerDb)));
    await assertFails(acknowledge(strangerDb, stranger));
  });

  it("lets only the owner resolve their alert", async () => {
    await raise(ownerDb);
    const resolve = (db: Firestore) =>
      setDoc(alertRef(db), { status: "resolved", resolvedAt: serverTimestamp() });
    await assertFails(resolve(memberDb));
    await assertSucceeds(resolve(ownerDb));
    await assertSucceeds(raise(ownerDb));
  });

  it("acknowledges only the alert version the caregiver saw", async () => {
    const link = await createInvite(ownerDb, owner);
    await claimInvite(memberDb, link, caregiver);
    const member = new FirestoreHelpAlerts(memberDb, {
      currentUser: { uid: caregiver },
    } as Auth);
    const ownerAlerts = new FirestoreHelpAlerts(ownerDb, {
      currentUser: { uid: owner },
    } as Auth);

    await ownerAlerts.raise();
    const first = await getDocFromServer(alertRef(memberDb));
    await ownerAlerts.raise();
    const second = await getDocFromServer(alertRef(memberDb));
    await expect(member.acknowledge(owner, first.get("raisedAt").toMillis()))
      .rejects.toThrow("This help alert has changed.");
    expect((await getDocFromServer(alertRef(ownerDb))).get("status")).toBe("active");
    const raisedAt = second.get("raisedAt").toMillis();
    await member.acknowledge(owner, raisedAt);
    expect((await getDocFromServer(alertRef(ownerDb))).get("status")).toBe("acknowledged");
    await ownerAlerts.resolve();
    await expect(member.acknowledge(owner, raisedAt)).rejects.toThrow("This help alert has changed.");
  });
});
