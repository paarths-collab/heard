// @vitest-environment node
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import type { Auth } from "firebase/auth";
import {
  disableNetwork,
  doc,
  enableNetwork,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Firestore,
  type SnapshotMetadata,
  type Unsubscribe,
} from "firebase/firestore";
import { expect, it, vi } from "vitest";
import { FirestorePhraseRepo } from "../../../firebase/phrases";
import {
  createInvite,
  claimInvite,
  revokeCaregiver,
} from "../../../firebase/pairing/invites";
import {
  profileName,
  watchMemberships,
  watchSync,
  type Memberships,
} from "./subscriptions";

let caregiverDb: Firestore;
vi.mock("../../../firebase/client", () => ({
  getFirebase: () => ({ db: caregiverDb }),
}));

it.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)(
  "discovers the paired profile, delivers q5 to the owner and acknowledges an offline edit on reconnect",
  async () => {
    const env = await initializeTestEnvironment({
      projectId: "demo-t12-dashboard-tests",
      firestore: { rules: readFileSync("firestore.rules", "utf8") },
    });
    const stops: Unsubscribe[] = [];
    try {
      await env.clearFirestore();
      const ownerDb = doc(
        env.authenticatedContext("owner").firestore(),
        "profiles/owner",
      ).firestore;
      caregiverDb = doc(
        env.authenticatedContext("caregiver").firestore(),
        "profiles/owner",
      ).firestore;
      await setDoc(doc(ownerDb, "profiles/owner"), {
        ownerUid: "owner",
        displayName: "Example",
        language: "en",
        nameAliases: [],
        createdAt: serverTimestamp(),
      });
      await claimInvite(
        caregiverDb,
        await createInvite(ownerDb, "owner"),
        "caregiver",
      );

      let memberships: Memberships | undefined;
      const errors = vi.fn();
      stops.push(
        watchMemberships(
          "caregiver",
          (next) => {
            memberships = next;
          },
          errors,
        ),
      );
      await vi.waitFor(() => expect(memberships?.active).toEqual(["owner"]));
      expect(await profileName("owner")).toBe("Example");

      const photo = "data:image/jpeg;base64,/9j/2Q==";
      let ownerPhoto: string | null | undefined;
      let ownerText: string | undefined;
      let metadata: SnapshotMetadata | undefined;
      stops.push(
        onSnapshot(
          doc(ownerDb, "profiles/owner/phrases/q5"),
          (snapshot) => {
            ownerPhoto = snapshot.get("photo");
            ownerText = snapshot.get("text");
          },
          errors,
        ),
      );
      stops.push(
        watchSync(
          "owner",
          (next) => {
            metadata = next;
          },
          errors,
        ),
      );
      const repo = new FirestorePhraseRepo(
        caregiverDb,
        { currentUser: { uid: "caregiver" } } as Auth,
        "owner",
      );
      await repo.create({
        code: "q5",
        text: "Open the window.",
        category: "daily",
        displayOrder: 0,
        pinned: false,
      });
      await vi.waitFor(() => expect(ownerText).toBe("Open the window."));
      await expect(
        repo.create({
          code: "q5",
          text: "Duplicate",
          category: "daily",
          displayOrder: 1,
          pinned: false,
        }),
      ).rejects.toThrow(/already used/);

      await repo.update("q5", { photo });
      await vi.waitFor(() => expect(ownerPhoto).toBe(photo));
      await expect(repo.update("q5", { photo: "https://example.org/image" })).rejects.toMatchObject({ code: "permission-denied" });
      await expect(repo.renameCode("q5", "q6")).resolves.toMatchObject({ photo });
      await repo.renameCode("q6", "q5");
      await repo.update("q5", { photo: null });
      await vi.waitFor(() => expect(ownerPhoto).toBeNull());
      await disableNetwork(caregiverDb);
      const queued = repo.update("q5", { text: "Close the window." });
      await vi.waitFor(() =>
        expect(metadata).toMatchObject({
          fromCache: true,
          hasPendingWrites: true,
        }),
      );
      expect(ownerText).toBe("Open the window.");
      await enableNetwork(caregiverDb);
      await queued;
      await vi.waitFor(() => {
        expect(metadata).toMatchObject({
          fromCache: false,
          hasPendingWrites: false,
        });
        expect(ownerText).toBe("Close the window.");
      });
      expect(errors).not.toHaveBeenCalled();

      await revokeCaregiver(ownerDb, "owner", "caregiver");
      await vi.waitFor(() => expect(memberships?.active).toEqual([]));
      await expect(repo.update("q5", { photo })).rejects.toMatchObject({code: "permission-denied"});
      await expect(repo.remove("q5")).rejects.toMatchObject({
        code: "permission-denied",
      });
    } finally {
      stops.forEach((stop) => stop());
      await env.cleanup();
    }
  },
  15000,
);
