import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { SelectableTile, useSection } from "../../accessibility/components";
import { getFirebase } from "../client";
import { useAuth } from "../hooks";
import { revokeCaregiver } from "./invites";

const sectionId = "caregiver-list";

function OwnerList({ uid }: { uid: string }) {
  const [members, setMembers] = useState<string[]>();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useSection({ id: sectionId, label: "Active caregivers" });
  useEffect(() => {
    const ref = collection(getFirebase().db, "profiles", uid, "caregivers");
    return onSnapshot(
      query(ref, where("status", "==", "active")),
      (snapshot) => {
        setMembers(snapshot.docs.map((member) => member.id));
      },
      () => {
        setMembers(undefined);
        setMessage("Could not load caregivers.");
      },
    );
  }, [uid]);
  const position = Math.min(index, Math.max(0, (members?.length ?? 0) - 1));
  const member = members?.[position];
  async function revoke() {
    if (!member) return;
    setBusy(true);
    try {
      await revokeCaregiver(getFirebase().db, uid, member);
      setMessage("Caregiver access revoked.");
    } catch {
      setMessage("Could not revoke access. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Active caregivers</h2>
      <p role="status">
        {message ||
          (!members
            ? "Loading caregivers…"
            : !member
              ? "No active caregivers."
              : "")}
      </p>
      {members && member && (
        <>
          <p>
            Caregiver {position + 1} of {members.length} · {member}
          </p>
          {members.length > 1 && (
            <>
              <SelectableTile
                sectionId={sectionId}
                id="previous-caregiver"
                label="Previous caregiver"
                disabled={busy || position === 0}
                onActivate={() => setIndex(position - 1)}
              />
              <SelectableTile
                sectionId={sectionId}
                id="next-caregiver"
                label="Next caregiver"
                disabled={busy || position + 1 === members.length}
                onActivate={() => setIndex(position + 1)}
              />
            </>
          )}
          <SelectableTile
            sectionId={sectionId}
            id={`revoke-${member}`}
            label={`Revoke access for ${member}`}
            disabled={busy}
            onActivate={() => void revoke()}
          />
        </>
      )}
    </section>
  );
}

export function CaregiverList() {
  const { user } = useAuth();
  return user ? (
    <OwnerList key={user.uid} uid={user.uid} />
  ) : (
    <p>Sign in as the profile owner to manage caregivers.</p>
  );
}
