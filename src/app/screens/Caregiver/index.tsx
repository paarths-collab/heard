import { useEffect, useState } from "react";
import { useSection } from "../../../accessibility/components";
import { useAuth } from "../../../firebase";
import { Button, sectionId, useControl } from "./controls";
import { PhraseManager } from "./PhraseManager";
import { HelpAlerts } from "./HelpAlerts";
import {
  watchMemberships,
  profileName,
  accessDenied,
  removedMessage,
  type Memberships,
} from "./subscriptions";
import styles from "./caregiver.module.css";

function ProfileOption({ id }: { id: string }) {
  const [name, setName] = useState(id);
  useEffect(() => {
    let active = true;
    void profileName(id).then(
      (name) => {
        if (active) setName(name);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [id]);
  return <option value={id}>{name}</option>;
}

function ProfilePicker({
  ids,
  selected,
  choose,
}: {
  ids: string[];
  selected: string;
  choose: (id: string) => void;
}) {
  const picker = useControl<HTMLSelectElement>("Communicator profile");
  return (
    <label className={styles.field}>
      Communicator profile
      <select
        {...picker}
        value={selected}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="" disabled>
          Choose a profile
        </option>
        {ids.map((id) => (
          <ProfileOption key={id} id={id} />
        ))}
      </select>
    </label>
  );
}

function Profiles({ uid }: { uid: string }) {
  const [members, setMembers] = useState<Memberships>();
  const [selected, setSelected] = useState("");
  const [error, setError] = useState<Error>();

  useEffect(
    () =>
      watchMemberships(
        uid,
        (value) => {
          setMembers(value);
          // Keep the current choice if it disappears, so revocation closes its editor
          // instead of silently redirecting the next edit to a different profile.
          if (value.active.length === 1)
            setSelected((previous) => previous || value.active[0]!);
        },
        setError,
      ),
    [uid],
  );

  if (error)
    return (
      <p role="alert">
        {accessDenied(error)
          ? removedMessage
          : "Could not load your profiles. Reload to try again."}
      </p>
    );
  if (!members) return <p role="status">Loading your profiles…</p>;
  const active = members.active.includes(selected);
  const removed =
    (selected && !active) || (!selected && members.revoked.length > 0);
  return (
    <>
      {removed && <p role="alert">{removedMessage}</p>}
      <HelpAlerts profileIds={members.active} />
      {members.active.length ? (
        <>
          <p>Keep this page open to receive help alerts.</p>
          <ProfilePicker
            ids={members.active}
            selected={active ? selected : ""}
            choose={setSelected}
          />
        </>
      ) : (
        <p>
          {!removed && "No paired profiles. "}
          Ask the person you help to open{" "}
          <strong>Settings → Caregivers → Add caregiver</strong> on their
          device. Scan the QR code or open the invitation link on this device,
          then accept it with this Google account.
        </p>
      )}
      {active && <PhraseManager key={selected} profileId={selected} />}
    </>
  );
}

export default function Caregiver() {
  const auth = useAuth();
  useSection({ id: sectionId, label: "Caregiver" });
  const [signingIn, setSigningIn] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signIn() {
    setSigningIn(true);
    setFailed(false);
    try {
      await auth.signIn("caregiver");
    } catch {
      setFailed(true);
    } finally {
      setSigningIn(false);
    }
  }
  return (
    <section className={styles.dashboard}>
      <h1>Caregiver</h1>
      {auth.error ? (
        <p role="alert">
          Google sign-in is unavailable. Check your connection and Firebase
          configuration.
        </p>
      ) : auth.loading ? (
        <p role="status">Checking your account…</p>
      ) : auth.user?.providerData.some(
          (provider) => provider.providerId === "google.com",
        ) ? (
        <Profiles key={auth.user.uid} uid={auth.user.uid} />
      ) : (
        <>
          <p>
            Open your caregiver invitation to pair, or sign in with the Google
            account that accepted it. You can manage saved phrases and see
            help alerts while this page is open.
          </p>
          <Button
            className={styles.primary}
            onClick={() => void signIn()}
            disabled={signingIn}
          >
            Sign in with Google
          </Button>
          {failed && (
            <p role="alert">Sign-in could not be completed. Try again.</p>
          )}
        </>
      )}
    </section>
  );
}
