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

/** Online, a rejected write (rules, App Check, auth) fails within this time. */
const CONFIRM_MS = 5000;

/**
 * Wait until the write is confirmed or clearly queued. Offline, the local
 * cache keeps it and sends it when the connection returns, so that counts as
 * done; online, a server rejection is reported so the person can try again.
 */
async function confirmWrite(write: Promise<void>, failure: string): Promise<void> {
  write.catch(() => {}); // A late rejection, after reconnecting, must not go unhandled.
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const queued = new Promise<void>((resolve) => (timer = setTimeout(resolve, CONFIRM_MS)));
  try {
    await Promise.race([write, queued]);
  } catch {
    throw new Error(failure);
  } finally {
    clearTimeout(timer);
  }
}

export class FirestoreHelpAlerts implements HelpAlertService {
  constructor(
    private db: Firestore,
    private auth: Auth,
  ) {}

  async raise(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error("Sign in so family members can receive help alerts.");
    await confirmWrite(
      setDoc(alertRef(this.db, uid), { status: "active", raisedAt: serverTimestamp() }),
      "The help alert did not reach family.",
    );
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
    await confirmWrite(
      setDoc(alertRef(this.db, uid), { status: "resolved", resolvedAt: serverTimestamp() }),
      "Could not tell family you are OK.",
    );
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
