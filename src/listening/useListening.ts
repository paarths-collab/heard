import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Services } from "../contracts";
import { ListeningSession, type ListeningState } from "./ListeningSession";

const sessions = new WeakMap<Services, ListeningSession>();

/** The single listening session for this set of services. */
export function listeningSessionFor(services: Services): ListeningSession {
  let session = sessions.get(services);
  if (!session) {
    session = new ListeningSession(services);
    sessions.set(services, session);
  }
  return session;
}

/** Live listening state and the session that owns it. */
export function useListening(services: Services): {
  state: ListeningState;
  session: ListeningSession;
} {
  const session = listeningSessionFor(services);
  const subscribe = useCallback(
    (notify: () => void) => session.subscribe(notify),
    [session],
  );
  const state = useSyncExternalStore(subscribe, () => session.getState());
  return { state, session };
}

/**
 * Stops listening when the page is hidden or unloaded and when the app
 * unmounts. Rendered once by `ServicesProvider`.
 */
export function ListeningRegistration({ services }: { services: Services }) {
  useEffect(() => {
    const session = listeningSessionFor(services);
    const onHidden = () => {
      if (document.visibilityState === "hidden") session.stop();
    };
    const onPageHide = () => session.stop();
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onHidden);
      if (session.active) session.stop();
    };
  }, [services]);
  return null;
}
