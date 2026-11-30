import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { useServices } from "../app/services/ServicesProvider";
import type { Phrase, PhraseRepo } from "../contracts/phrase";
import { firebaseError, getFirebase } from "./client";
import { ensureCommunicatorProfile, type Profile } from "./profile";

export function useAuth() {
  const [state, setState] = useState<{
    user: User | null;
    loading: boolean;
    error: Error | null;
  }>({ user: null, loading: !firebaseError, error: firebaseError });
  useEffect(() => {
    if (firebaseError) return;
    return onAuthStateChanged(
      getFirebase().auth,
      (user) => setState({ user, loading: false, error: null }),
      (error) => setState({ user: null, loading: false, error }),
    );
  }, []);

  return {
    ...state,
    async signIn(role: "communicator" | "caregiver" = "communicator") {
      const { user } = await signInWithPopup(
        getFirebase().auth,
        new GoogleAuthProvider(),
      );
      if (role === "communicator") await ensureCommunicatorProfile(user);
      return user;
    },
    signOut: () => signOut(getFirebase().auth),
  };
}

/** Subscribe to the owner's profile, or a specified profile after caregiver pairing. */
export function useProfile(profileId?: string) {
  const { user, loading: authLoading, error: authError } = useAuth();
  const uid = user?.uid;
  const id = profileId ?? uid;
  const [state, setState] = useState<{
    uid: string;
    id: string;
    profile: Profile | null;
    error: Error | null;
  }>();
  useEffect(() => {
    if (!user || !id) return;
    let active = true;
    const fail = (error: Error) => {
      if (active) setState({ uid: user.uid, id, profile: null, error });
    };
    const ref = doc(getFirebase().db, "profiles", id);
    const stop = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!active) return;
        const data = snapshot.data({ serverTimestamps: "estimate" });
        if (!data && !profileId && !snapshot.metadata.fromCache) {
          // Recover if setup was interrupted between authentication and profile creation.
          void ensureCommunicatorProfile(user).catch(fail);
          return;
        }
        const profile: Profile | null = data
          ? {
              id,
              ownerUid: data.ownerUid,
              displayName: data.displayName,
              nameAliases: data.nameAliases,
              language: data.language,
              createdAt: data.createdAt.toMillis(),
            }
          : null;
        setState({ uid: user.uid, id, profile, error: null });
      },
      fail,
    );
    return () => {
      active = false;
      stop();
    };
  }, [id, profileId, user]);
  const current = state?.uid === uid && state?.id === id ? state : undefined;
  return {
    profile: current?.profile ?? null,
    loading: authLoading || Boolean(uid && id && !current),
    error: authError ?? current?.error ?? null,
  };
}

/** Defaults to the Communicator repo. Caregiver screens can supply a profile-scoped repo. */
export function usePhrases(repo?: PhraseRepo) {
  const { phrases: defaultRepo } = useServices();
  const source = repo ?? defaultRepo;
  const [state, setState] = useState<{
    source: PhraseRepo;
    phrases: Phrase[];
    error: Error | null;
  }>();
  useEffect(
    () =>
      source.subscribe(
        (phrases) => setState({ source, phrases, error: null }),
        (error) =>
          setState((previous) => ({
            source,
            phrases: !repo && previous?.source === source ? previous.phrases : [],
            error,
          })),
      ),
    [repo, source],
  );
  const current = state?.source === source ? state : undefined;
  return {
    phrases: current?.phrases ?? [],
    loading: !current,
    error: current?.error ?? null,
  };
}
