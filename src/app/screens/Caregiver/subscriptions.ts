import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
  type SnapshotMetadata,
} from "firebase/firestore";
import { getFirebase } from "../../../firebase/client";

export interface Memberships {
  active: string[];
  revoked: string[];
}

export function watchMemberships(
  uid: string,
  next: (value: Memberships) => void,
  fail: (error: Error) => void,
) {
  const mine = query(
    collectionGroup(getFirebase().db, "caregivers"),
    where("caregiverUid", "==", uid),
  );
  return onSnapshot(
    mine,
    (snapshot) => {
      const active: string[] = [];
      const revoked: string[] = [];
      for (const member of snapshot.docs) {
        const profile = member.ref.parent.parent;
        if (!profile || profile.parent.path !== "profiles" || member.id !== uid)
          continue;
        if (member.get("status") === "active") active.push(profile.id);
        else if (member.get("status") === "revoked") revoked.push(profile.id);
      }
      next({ active, revoked });
    },
    fail,
  );
}

export async function profileName(id: string): Promise<string> {
  const profile = await getDoc(doc(getFirebase().db, "profiles", id));
  return profile.get("displayName") || id;
}

// Match FirestorePhraseRepo.subscribe's query so both listeners share a watch on the backend.
export function watchSync(
  id: string,
  next: (metadata: SnapshotMetadata) => void,
  fail: (error: Error) => void,
) {
  const phrases = collection(getFirebase().db, "profiles", id, "phrases");
  return onSnapshot(
    query(phrases, orderBy("displayOrder")),
    { includeMetadataChanges: true },
    (snapshot) => next(snapshot.metadata),
    fail,
  );
}

export function accessDenied(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "permission-denied"
  );
}

export const removedMessage =
  "Your caregiver access to this profile was removed.";
