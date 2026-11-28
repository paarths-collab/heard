import { useCallback, useEffect, useRef, useState } from "react";
import type { HelpAlert } from "../../../contracts";
import { playAttentionTone } from "../../../communication/speech/attention";
import { useServices } from "../../services/ServicesProvider";
import { useRecentHelpAlert } from "../../layout/useHelpAlert";
import { Button } from "./controls";
import { profileName } from "./subscriptions";
import styles from "./caregiver.module.css";

function minutesAgo(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / 60000));
  return minutes === 0 ? "just now" : minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
}

function ProfileAlert({ profileId }: { profileId: string }) {
  const { alerts } = useServices();
  const [name, setName] = useState("Your family member");
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const announced = useRef<number | null>(null);

  const watch = useCallback(
    (listener: (alert: HelpAlert | null) => void) =>
      alerts.watchProfile(profileId, listener, () => listener(null)),
    [alerts, profileId],
  );
  const { alert, now } = useRecentHelpAlert(watch);
  useEffect(() => {
    let active = true;
    void profileName(profileId).then(
      (value) => active && setName(value),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [profileId]);

  // Sound and vibrate once per new alert, never for one already seen or acknowledged.
  useEffect(() => {
    if (alert?.status !== "active" || announced.current === alert.raisedAt) return;
    announced.current = alert.raisedAt;
    navigator.vibrate?.([400, 200, 400, 200, 400]);
    void playAttentionTone();
  }, [alert]);

  if (!alert) return null;
  async function respond() {
    setSending(true);
    setFailed(false);
    try {
      await alerts.acknowledge(profileId);
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }
  if (alert.status === "acknowledged")
    return (
      <p className={styles.helpDone} role="status">
        {name}&apos;s help alert was answered.
      </p>
    );
  return (
    <div className={styles.helpAlert} role="alert">
      <p className={styles.helpTitle}>{name} needs help</p>
      <p>Asked {minutesAgo(alert.raisedAt, now)} on their communication board.</p>
      <Button
        className={styles.helpButton}
        onClick={() => void respond()}
        disabled={sending}
      >
        I&apos;m on my way
      </Button>
      {failed && <p>Could not send your reply. Check your connection and try again.</p>}
    </div>
  );
}

/** Help alerts from every profile this caregiver manages. Works while this page is open. */
export function HelpAlerts({ profileIds }: { profileIds: string[] }) {
  return (
    <>
      {profileIds.map((id) => (
        <ProfileAlert key={id} profileId={id} />
      ))}
    </>
  );
}
