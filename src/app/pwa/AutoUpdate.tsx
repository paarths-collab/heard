import { useContext, useEffect } from "react";
import type { Services } from "../../contracts";
import { keyboardSession } from "../../communication/keyboard/session";
import { listeningSessionFor } from "../../listening";
import { useServices } from "../services/ServicesProvider";
import { AppUpdateContext } from "./UpdateContext";

/** How often idleness is checked, and how long it must last before updating. */
export const IDLE_CHECK_MS = 1000;
export const IDLE_FOR_MS = 4000;

/**
 * True when reloading would interrupt nothing: no speech, no selection in
 * progress, no listening session or open question, and no unsent typing.
 */
/** Someone is typing, or a form holds edits that a reload would lose. */
function editing(): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  if (
    active instanceof HTMLElement &&
    (active.isContentEditable ||
      active instanceof HTMLTextAreaElement ||
      active instanceof HTMLSelectElement ||
      (active instanceof HTMLInputElement && !["button", "submit", "reset", "checkbox", "radio", "range"].includes(active.type)))
  )
    return true;
  return !!document.querySelector('[data-unsaved="true"]');
}

export function isIdle(services: Services): boolean {
  return (
    !editing() &&
    !services.speech.isSpeaking() &&
    services.selection.getState().dwellTargetId === null &&
    !listeningSessionFor(services).active &&
    !services.conversation.getState().lastQuestion &&
    !keyboardSession(services).snapshot().text
  );
}

/**
 * Installs a new version by itself as soon as the person is not in the middle
 * of anything, so nobody has to find an update button or clear caches.
 */
export function AutoUpdate() {
  const apply = useContext(AppUpdateContext);
  const services = useServices();
  useEffect(() => {
    if (!apply) return;
    let idleSince: number | null = null;
    const timer = setInterval(() => {
      if (!isIdle(services)) {
        idleSince = null;
        return;
      }
      idleSince ??= Date.now();
      if (Date.now() - idleSince >= IDLE_FOR_MS) {
        clearInterval(timer);
        apply();
      }
    }, IDLE_CHECK_MS);
    return () => clearInterval(timer);
  }, [apply, services]);
  return null;
}
