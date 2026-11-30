import { useEffect, useLayoutEffect, useState } from "react";
import { doc, getDocFromServer } from "firebase/firestore";
import { useLocation, useNavigate } from "react-router-dom";
import { SelectableTile, useSection } from "../../../accessibility/components";
import { getFirebase, useAuth } from "../../../firebase";
import {
  claimInvite,
  inviteLifetimeMs,
  parsePairingFragment,
  type PairingLink,
} from "../../../firebase/pairing/invites";

type PairAuth = ReturnType<typeof useAuth>;
const sectionId = "pair";

function Claim({
  invite,
  uid,
  account,
  signOut,
  openedAt,
}: {
  invite: PairingLink;
  uid: string;
  account: string;
  signOut: PairAuth["signOut"];
  openedAt: number;
}) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<
    | "ready"
    | "waiting"
    | "success"
    | "used"
    | "member"
    | "revoked"
    | "unavailable"
    | "retry"
  >("ready");
  const [expired, setExpired] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);
  useEffect(() => {
    // Even a freshly created link will have expired ten minutes after it was opened.
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, openedAt + inviteLifetimeMs - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [openedAt]);

  async function claim() {
    setStatus("waiting");
    try {
      await claimInvite(getFirebase().db, invite, uid);
      setStatus("success");
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "permission-denied" && code !== "not-found") {
        setStatus("retry");
        return;
      }
      // The caller may inspect their own membership, but only the owner can read invites.
      try {
        const receipt = await getDocFromServer(
          doc(
            getFirebase().db,
            "profiles",
            invite.profileId,
            "caregivers",
            uid,
          ),
        );
        const membership = receipt.data();
        if (membership?.status === "revoked") {
          setStatus("revoked");
          return;
        }
        if (membership?.status === "active") {
          setStatus(
            membership.inviteToken === invite.token ? "used" : "member",
          );
          return;
        }
      } catch {
        // Missing or unreadable receipts provide no information about the invite.
      }
      setStatus("unavailable");
    }
  }

  async function changeAccount() {
    setSwitching(true);
    setSwitchFailed(false);
    try {
      await signOut();
    } catch {
      setSwitchFailed(true);
    } finally {
      setSwitching(false);
    }
  }

  if (status === "success" || status === "used" || status === "member")
    return (
      <>
        <p role="status">
          {status === "success"
            ? "You’re paired with this profile."
            : status === "member"
              ? "You already manage this profile."
              : "You already used this invitation."}
        </p>
        <SelectableTile
          sectionId={sectionId}
          id="pair-dashboard"
          label="Open caregiver dashboard"
          onActivate={() => navigate("/caregiver")}
        />
      </>
    );
  if (status === "revoked")
    return (
      <p role="status">
        Your caregiver access was revoked. Contact the profile owner.
      </p>
    );
  if (expired && status !== "waiting")
    return (
      <p role="status">
        This invitation has expired. Ask the profile owner for a new link.
      </p>
    );
  if (status === "unavailable")
    return (
      <p role="alert">
        Pairing is unavailable. The link may have expired, been used, or been
        canceled. Ask the profile owner for a new link.
      </p>
    );
  return (
    <div data-unsaved="true">
      <p>Signed in as {account}.</p>
      <p role="status">
        {status === "waiting"
          ? "Waiting for pairing confirmation…"
          : status === "retry"
            ? "Pairing was interrupted. Check your connection and try again."
            : "Accept to manage this person's saved phrases and see their help alerts on the Caregiver page."}
      </p>
      <SelectableTile
        sectionId={sectionId}
        id="pair-accept"
        label="Accept invitation"
        disabled={status === "waiting" || switching}
        onActivate={() => void claim()}
      />
      <SelectableTile
        sectionId={sectionId}
        id="pair-switch"
        label="Use another Google account"
        disabled={status === "waiting" || switching}
        onActivate={() => void changeAccount()}
      />
      {switchFailed && <p role="alert">Could not sign out. Try again.</p>}
    </div>
  );
}

function Authenticate({ auth, owner }: { auth: PairAuth; owner: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function signIn() {
    setBusy(true);
    setError(false);
    try {
      if (owner) await auth.signOut();
      else await auth.signIn("caregiver");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div data-unsaved="true">
      <p>
        {owner
          ? "You’re signed in as the profile owner. Open the invitation on your caregiver’s device, or sign out here to switch accounts."
          : "Sign in with your Google account to accept this invitation."}
      </p>
      {error && (
        <p role="alert">
          The account change could not be completed. Try again.
        </p>
      )}
      <SelectableTile
        sectionId={sectionId}
        id="pair-account"
        label={owner ? "Sign out" : "Sign in with Google"}
        disabled={busy}
        onActivate={() => void signIn()}
      />
    </div>
  );
}

function PairInvitation({ fragment }: { fragment: string }) {
  const auth = useAuth();
  const navigate = useNavigate();
  useSection({ id: sectionId, label: "Pair" });
  const invite = parsePairingFragment(fragment);
  const [openedAt] = useState(Date.now);
  useLayoutEffect(() => {
    if (window.location.hash)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
  }, []);

  return (
    <section>
      <h1>Pair</h1>
      {!invite ? (
        <p role="alert">
          Invalid invitation. Open the complete pairing link from the profile
          owner.
        </p>
      ) : auth.error ? (
        <p role="alert">
          Google sign-in is unavailable. Check the Firebase configuration and
          connection.
        </p>
      ) : auth.loading ? (
        <p role="status">Checking your account…</p>
      ) : !auth.user || auth.user.uid === invite.profileId ? (
        <Authenticate auth={auth} owner={Boolean(auth.user)} />
      ) : (
        <Claim
          key={auth.user.uid}
          invite={invite}
          openedAt={openedAt}
          uid={auth.user.uid}
          account={auth.user.email || auth.user.displayName || "your Google account"}
          signOut={auth.signOut}
        />
      )}
      <SelectableTile
        sectionId={sectionId}
        id="pair-home"
        label="Back to Home"
        onActivate={() => navigate("/")}
      />
    </section>
  );
}

export default function Pair() {
  const location = useLocation();
  return (
    <PairInvitation
      key={location.key + location.hash}
      fragment={location.hash}
    />
  );
}
