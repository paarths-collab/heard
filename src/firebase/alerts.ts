import { onAuthStateChanged, type Auth } from "firebase/auth";
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentSnapshot,
  type Firestore,
} from "firebase/firestore";
import type { HelpAlert, HelpAlertService } from "../contracts/alerts";
import { InMemoryHelpAlerts } from "../contracts/fakes/InMemoryHelpAlerts";
import { firebaseError, getFirebase } from "./client";

// One document per profile: profiles/{profileId}/alerts/help.
// It carries status and times only, never phrase text or conversation content.
function alertRef(db: Firestore, profileId: string) {
  return doc(db, "profiles", profileId, "alerts", "help");
}

function toAlert(snapshot: DocumentSnapshot): HelpAlert | null {
  const data = snapshot.data({ serverTimestamps: "estimate" });
  if (!data || (data.status !== "active" && data.status !== "acknowledged"))
    return null;
  return {
    status: data.status,
    raisedAt: data.raisedAt?.toMillis?.() ?? Date.now(),
    acknowledgedAt: data.acknowledgedAt?.toMillis?.(),
    pending: snapshot.metadata.hasPendingWrites,
  };
}

export class FirestoreHelpAlerts implements HelpAlertService {
  constructor(
    private db: Firestore,
    private auth: Auth,
  ) {}

  async raise(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error("Sign in so family members can receive help alerts.");
    // Not awaited past the local write: offline, the cache queues it until the connection returns.
    void setDoc(alertRef(this.db, uid), {
      status: "active",
      raisedAt: serverTimestamp(),
    }).catch(() => {});
  }

  watch(listener: (alert: HelpAlert | null) => void): () => void {
    let stop: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(this.auth, (user) => {
      stop?.();
      stop = undefined;
      listener(null);
      if (!user) return;
      stop = onSnapshot(
        alertRef(this.db, user.uid),
        { includeMetadataChanges: true },
        (snapshot) => listener(toAlert(snapshot)),
        () => listener(null),
      );
    });
    return () => {
      stop?.();
      stopAuth();
    };
  }

  watchProfile(
    profileId: string,
    listener: (alert: HelpAlert | null) => void,
    onError?: (error: Error) => void,
  ): () => void {
    return onSnapshot(
      alertRef(this.db, profileId),
      { includeMetadataChanges: true },
      (snapshot) => listener(toAlert(snapshot)),
      (error) => onError?.(error),
    );
  }

  async resolve(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    // A resolved alert reads as no alert, on this device and on family devices.
    void setDoc(alertRef(this.db, uid), {
      status: "resolved",
      resolvedAt: serverTimestamp(),
    }).catch(() => {});
  }

  async acknowledge(profileId: string): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error("Sign in to respond to help alerts.");
    await updateDoc(alertRef(this.db, profileId), {
      status: "acknowledged",
      acknowledgedBy: uid,
      acknowledgedAt: serverTimestamp(),
    });
  }
}

export function createHelpAlerts(): HelpAlertService {
  if (firebaseError) return new InMemoryHelpAlerts(false);
  const { auth, db } = getFirebase();
  return new FirestoreHelpAlerts(db, auth);
}
