import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type Firestore,
} from "firebase/firestore";

export const inviteLifetimeMs = 10 * 60 * 1000;

export interface PairingLink {
  profileId: string;
  token: string;
}

export function generateToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function pairingUrl(origin: string, { profileId, token }: PairingLink) {
  const url = new URL("/pair", origin);
  url.hash = encodeURIComponent(profileId) + "." + token;
  return url.href;
}

export function parsePairingFragment(fragment: string): PairingLink | null {
  const match = /^#(.+)\.([A-Za-z0-9_-]{43})$/.exec(fragment);
  if (!match) return null;
  try {
    const profileId = decodeURIComponent(match[1]!);
    if (
      profileId.length > 128 ||
      profileId.includes("/") ||
      profileId === "." ||
      profileId === ".."
    )
      return null;
    return { profileId, token: match[2]! };
  } catch {
    return null;
  }
}

export async function createInvite(db: Firestore, ownerUid: string) {
  const token = generateToken();
  const expiresAt = Date.now() + inviteLifetimeMs;
  await setDoc(doc(db, "profiles", ownerUid, "invites", token), {
    createdBy: ownerUid,
    createdAt: serverTimestamp(),
    usedBy: null,
    expiresAt: Timestamp.fromMillis(expiresAt),
  });
  return { profileId: ownerUid, token, expiresAt };
}

export function cancelInvite(db: Firestore, { profileId, token }: PairingLink) {
  return deleteDoc(doc(db, "profiles", profileId, "invites", token));
}

export function claimInvite(
  db: Firestore,
  { profileId, token }: PairingLink,
  uid: string,
) {
  const batch = writeBatch(db);
  batch.set(doc(db, "profiles", profileId, "caregivers", uid), {
    caregiverUid: uid,
    status: "active",
    invitedAt: serverTimestamp(),
    inviteToken: token,
  });
  batch.update(doc(db, "profiles", profileId, "invites", token), {
    usedBy: uid,
    usedAt: serverTimestamp(),
  });
  return batch.commit();
}

export function revokeCaregiver(db: Firestore, profileId: string, uid: string) {
  return deleteDoc(doc(db, "profiles", profileId, "caregivers", uid));
}
