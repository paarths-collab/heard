import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { doc, onSnapshot } from "firebase/firestore";
import {
  SelectableTile,
  useSection,
  useSelectable,
} from "../../accessibility/components";
import { getFirebase } from "../client";
import { useAuth } from "../hooks";
import { cancelInvite, createInvite, pairingUrl } from "./invites";
import styles from "./pairing.module.css";

const sectionId = "add-caregiver";

function InviteLink({ url }: { url: string }) {
  const { ref, focused } = useSelectable<HTMLAnchorElement>({
    id: "open-invite",
    sectionId,
    label: "Open pairing link",
    onActivate: () => window.location.assign(url),
  });
  return (
    <a
      ref={ref}
      className={styles.link}
      data-focused={focused}
      href={url}
      onClick={(event) => event.preventDefault()}
    >
      Open pairing link
    </a>
  );
}

function OwnerInvite({ uid }: { uid: string }) {
  const [invite, setInvite] =
    useState<Awaited<ReturnType<typeof createInvite>>>();
  const [now, setNow] = useState(Date.now);
  const [qr, setQr] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const url = invite ? pairingUrl(window.location.origin, invite) : "";
  useSection({ id: sectionId, label: "Add caregiver" });

  useEffect(() => {
    if (!invite) return;
    let active = true;
    void QRCode.toDataURL(url, { width: 256, margin: 4 }).then(
      (image) => {
        if (active) setQr(image);
      },
      () => {
        if (active)
          setMessage("The QR code is unavailable. Share the link below.");
      },
    );
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const stop = onSnapshot(
      doc(getFirebase().db, "profiles", uid, "invites", invite.token),
      (snapshot) => {
        if (snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache)
          return;
        if (!snapshot.exists() || snapshot.data().usedBy) {
          setMessage(
            snapshot.exists() ? "Invitation accepted." : "Invitation canceled.",
          );
          setInvite(undefined);
        }
      },
      () => setMessage("Live invitation updates are unavailable."),
    );
    return () => {
      active = false;
      clearInterval(timer);
      stop();
    };
  }, [invite, uid, url]);

  async function create() {
    setBusy(true);
    setMessage("");
    setQr("");
    try {
      const next = await createInvite(getFirebase().db, uid);
      setNow(Date.now());
      setInvite(next);
    } catch {
      setMessage(
        "Could not create an invitation. Check your connection and device clock, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!invite) return;
    setBusy(true);
    try {
      await cancelInvite(getFirebase().db, invite);
      setInvite(undefined);
      setMessage("Invitation closed.");
    } catch {
      setMessage("Could not cancel this invitation. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const remaining = invite
    ? Math.max(0, Math.ceil((invite.expiresAt - now) / 1000))
    : 0;
  return (
    <section data-unsaved={busy || remaining > 0}>
      <h2>Add caregiver</h2>
      <p role="status">{message}</p>
      {invite && remaining > 0 ? (
        <>
          <p>
            Ask your caregiver to scan the code or open this link on their
            device.
          </p>
          <div className={styles.qr}>
            {qr && (
              <img
                width="256"
                height="256"
                src={qr}
                alt="Caregiver pairing link"
              />
            )}
          </div>
          <p className={styles.linkText}>{url}</p>
          <InviteLink url={url} />
          <p role="timer">
            Link expires in {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")}
          </p>
          <SelectableTile
            id="copy-invite"
            sectionId={sectionId}
            label="Copy link"
            onActivate={() => {
              void Promise.resolve()
                .then(() => navigator.clipboard.writeText(url))
                .then(
                  () => setMessage("Link copied."),
                  () => setMessage("Select the link text to copy it."),
                );
            }}
          />
          <SelectableTile
            id="cancel-invite"
            sectionId={sectionId}
            label="Cancel invitation"
            disabled={busy}
            onActivate={() => void cancel()}
          />
        </>
      ) : (
        <>
          {invite && <p>Invitation expired.</p>}
          <SelectableTile
            id="create-invite"
            sectionId={sectionId}
            label="Create invitation"
            disabled={busy}
            onActivate={() => void create()}
          />
        </>
      )}
    </section>
  );
}

export function AddCaregiver() {
  const { user } = useAuth();
  return user ? (
    <OwnerInvite key={user.uid} uid={user.uid} />
  ) : (
    <p>Sign in as the profile owner to add a caregiver.</p>
  );
}
