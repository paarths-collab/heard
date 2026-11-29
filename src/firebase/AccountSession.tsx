import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { ServicesProvider } from "../app/services/ServicesProvider";
import { type LocalStore } from "../storage";
import { firebaseError, getFirebase } from "./client";
import { storageForUser } from "./accountStorage";
import { clearGuestSession, createGuestStorage } from "../storage/guest";

interface Session {
  revision: number;
  uid: string | null;
  store: LocalStore;
  signal: AbortSignal;
  isCurrent(): boolean;
}

/** Mount a fresh service graph only after Firebase restores the local sign-in. */
export function AccountSession({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session>();
  const revision = useRef(0);
  useEffect(() => {
    if (firebaseError) return;
    const { auth } = getFirebase();
    let lifetime: AbortController | undefined;
    let previous: string | null | undefined;
    let mounted = true;
    function change(user: User | null) {
      const uid = user?.uid ?? null;
      if (
        !mounted ||
        previous === uid ||
        (user && auth.currentUser?.uid !== uid)
      )
        return;
      previous = uid;
      lifetime?.abort();
      lifetime = new AbortController();
      const { signal } = lifetime;
      // A guest's tab memory belongs to that visit only; signing in ends it.
      if (user) clearGuestSession();
      setSession({
        uid,
        revision: ++revision.current,
        store: user ? storageForUser(user) : createGuestStorage(),
        signal,
        isCurrent: () =>
          !signal.aborted && (auth.currentUser?.uid ?? null) === uid,
      });
    }
    const unsubscribe = onAuthStateChanged(auth, change, () => change(null));
    return () => {
      mounted = false;
      lifetime?.abort();
      unsubscribe();
    };
  }, []);

  if (firebaseError)
    return <ServicesProvider guest>{children}</ServicesProvider>;
  if (!session) return <p role="status">Opening your communication board…</p>;
  return (
    <ServicesProvider
      key={session.revision}
      store={session.store}
      guest={session.uid === null}
      session={session}
    >
      {children}
    </ServicesProvider>
  );
}
