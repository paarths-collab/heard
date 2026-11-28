import { useEffect, useState } from "react";
import type { HelpAlert, HelpAlertService } from "../../contracts";
import { useServices } from "../services/ServicesProvider";

/** Alerts older than this are history, not something to show. */
export const HELP_ALERT_DISPLAY_MS = 30 * 60 * 1000;

/**
 * A recent help alert, or `null`. Re-checks every 30 seconds so an alert
 * expires and its age stays current while the screen is open.
 */
export function useRecentHelpAlert(
  watch: (listener: (alert: HelpAlert | null) => void) => () => void,
): { alert: HelpAlert | null; now: number } {
  const [latest, setLatest] = useState<HelpAlert | null>(null);
  const [now, setNow] = useState(0);
  useEffect(
    () =>
      watch((alert) => {
        setLatest(alert);
        setNow(Date.now());
      }),
    [watch],
  );
  useEffect(() => {
    if (!latest) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [latest]);
  const recent = latest && now - latest.raisedAt <= HELP_ALERT_DISPLAY_MS;
  return { alert: recent ? latest : null, now };
}

const ownAlert = new WeakMap<HelpAlertService, HelpAlertService["watch"]>();

/** The communicator's own help alert while it is recent enough to show. */
export function useHelpAlert(): HelpAlert | null {
  const { alerts } = useServices();
  let watch = ownAlert.get(alerts);
  if (!watch) {
    watch = alerts.watch.bind(alerts);
    ownAlert.set(alerts, watch);
  }
  return useRecentHelpAlert(watch).alert;
}

export function helpAlertMessage(alert: HelpAlert): string {
  if (alert.status === "acknowledged") return "Family saw your help alert.";
  if (alert.localOnly) return "Help said aloud on this device only.";
  if (alert.pending) return "Help alert will reach family when online.";
  return "Help alert sent to family.";
}
