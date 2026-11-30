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

function AlertResponse({
  name,
  raisedAt,
  now,
  acknowledge,
}: {
  name: string;
  raisedAt: number;
  now: number;
  acknowledge: () => Promise<void>;
}) {
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);

  async function respond() {
    setSending(true);
    setFailed(false);
    try {
      await acknowledge();
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={styles.helpAlert} role="alert">
      <p className={styles.helpTitle}>{name} needs help</p>
      <p>Asked {minutesAgo(raisedAt, now)} on their communication board.</p>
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

function ProfileAlert({ profileId }: { profileId: string }) {
  const { alerts } = useServices();
  const [name, setName] = useState("Your family member");
  const [attempt, setAttempt] = useState(0);
  const [failedAttempt, setFailedAttempt] = useState<number>();
  const announced = useRef<number | null>(null);

  const watch = useCallback(
    (listener: (alert: HelpAlert | null) => void) =>
      alerts.watchProfile(profileId, listener, () => {
        listener(null);
        setFailedAttempt(attempt);
      }),
    [alerts, attempt, profileId],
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

  if (failedAttempt === attempt)
    return (
      <div role="status">
        <p>Could not check help alerts for {name}.</p>
        <Button onClick={() => setAttempt(attempt + 1)}>Retry help alerts</Button>
      </div>
    );
  if (!alert) return null;
  if (alert.status === "acknowledged")
    return (
      <p className={styles.helpDone} role="status">
        {name}&apos;s help alert was answered.
      </p>
    );
  return (
    <AlertResponse
      key={alert.raisedAt}
      name={name}
      raisedAt={alert.raisedAt}
      now={now}
      acknowledge={() => alerts.acknowledge(profileId, alert.raisedAt)}
    />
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
