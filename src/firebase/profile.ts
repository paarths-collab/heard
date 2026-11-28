import type { User } from "firebase/auth";
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import type { PreferencesRepo } from "../contracts/storage";
import { getFirebase } from "./client";
import { newPhraseRef, phraseFields } from "./phrases";
import { essentialPhrases } from "./seeds";
import { storageForUser } from "./accountStorage";

export interface Profile {
  id: string;
  ownerUid: string;
  displayName: string;
  nameAliases: string[];
  language: "en";
  createdAt: number;
}

/** One owner profile per Google account, including across concurrent first sign-ins. */
export async function ensureCommunicatorProfile(
  user: User,
  preferences: PreferencesRepo = storageForUser(user).preferences,
) {
  const { auth, db } = getFirebase();
  const profile = doc(db, "profiles", user.uid);
  const prefs = await preferences.get();
  const sameDeviceOwner = !prefs.profileId || prefs.profileId === user.uid;
  await runTransaction(db, async (batch) => {
    const existing = await batch.get(profile);
    if (existing.exists()) {
      if (existing.get("ownerUid") !== user.uid)
        throw new Error("Profile owner mismatch.");
      return;
    }
    batch.set(profile, {
      ownerUid: user.uid,
      displayName:
        (sameDeviceOwner && prefs.displayName) || user.displayName || "",
      nameAliases: sameDeviceOwner ? prefs.nameAliases : [],
      language: "en",
      createdAt: serverTimestamp(),
    });
    const phrases = collection(profile, "phrases");
    for (const phrase of essentialPhrases) {
      batch.set(
        newPhraseRef(phrases, phrase.code),
        phraseFields(phrase, user.uid),
      );
    }
  });
  if (auth.currentUser?.uid !== user.uid)
    throw new Error("The signed-in account changed.");
  await preferences.update({ profileId: profile.id });
  return profile.id;
}
