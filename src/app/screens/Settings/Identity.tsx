import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { useSelectable } from "../../../accessibility/components";
import {
  ensureCommunicatorProfile,
  getFirebase,
  firebaseError,
  useAuth,
  useProfile,
} from "../../../firebase";
import { useServices } from "../../services/ServicesProvider";
import { Panel, useOperation, usePage } from "./Panel";
import styles from "./settings.module.css";

export function Account({ setup, next }: { setup?: boolean; next(): void }) {
  const { user, loading, signIn, signOut } = useAuth();
  const { preferences } = useServices();
  const { prefs } = usePage();
  const op = useOperation();
  const ready = user && user.uid === prefs.profileId;
  return (
    <Panel
      title="Google account"
      busy={op.busy || loading}
      notice={op.notice}
      hideNavigation={setup}
      actions={[
        {
          label: ready
            ? setup
              ? "Continue"
              : "Open setup wizard"
            : user
              ? "Create or restore profile"
              : "Sign in with Google",
          run: () =>
            op.run(async () => {
              if (!user) await signIn("communicator");
              else if (!ready)
                await ensureCommunicatorProfile(user, preferences);
              next();
            }, "Could not open your profile. Check your connection and try again."),
        },
        ...(!setup && user
          ? [
              {
                label: "Sign out",
                run: () => op.run(signOut, "Could not sign out."),
              },
            ]
          : []),
      ]}
    >
      <p>
        {loading
          ? "Checking your saved sign-in…"
          : user
            ? "Signed in as " +
              (user.displayName || user.email || "the profile owner") +
              "."
            : "Sign in once with the communicator’s Google account to create their profile and essential phrases."}
      </p>
    </Panel>
  );
}

function NameField({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change(text: string): void;
}) {
  const { ref } = useSelectable<HTMLInputElement>({
    id: "profile-name-field",
    sectionId: "settings-" + label,
    label,
    onActivate: () => ref.current?.focus(),
  });
  return (
    <label className={styles.field}>
      {label}
      <input
        ref={ref}
        value={value}
        autoComplete="off"
        onChange={(event) => change(event.target.value)}
      />
    </label>
  );
}

export function Names() {
  const { prefs } = usePage();
  const { profile } = useProfile(prefs.profileId ?? undefined);
  const { preferences } = useServices();
  const [field, setField] = useState<"displayName" | "nameAliases">();
  const [draft, setDraft] = useState("");
  const [group, setGroup] = useState("");
  const [upper, setUpper] = useState(false);
  const [message, setMessage] = useState("");
  const op = useOperation();
  function edit(key: "displayName" | "nameAliases") {
    setField(key);
    const displayName = prefs.displayName || profile?.displayName || "";
    const aliases = prefs.nameAliases.length
      ? prefs.nameAliases
      : (profile?.nameAliases ?? []);
    setDraft(key === "displayName" ? displayName : aliases.join(", "));
    setMessage("");
    setGroup("");
  }
  if (!field)
    return (
      <Panel
        title="Names"
        notice={message}
        actions={[
          { label: "Edit display name", run: () => edit("displayName") },
          { label: "Edit alternate names", run: () => edit("nameAliases") },
        ]}
      >
        <p>
          These names help recognize questions addressed to you. Your paired
          caregivers can see the names saved to your profile.
        </p>
        <p>
          Display name on this device · {prefs.displayName || "Unset"}
          <br />
          Alternate names and spellings ·{" "}
          {prefs.nameAliases.join(", ") || "None"}
        </p>
      </Panel>
    );
  const title =
    field === "displayName" ? "Display name" : "Alternate names and spellings";
  const back = { label: "Cancel", run: () => setField(undefined) };
  function append(char: string) {
    setDraft((text) => text + (upper ? char.toUpperCase() : char));
    setGroup("");
  }
  if (group)
    return (
      <Panel
        title="Spell a name"
        back={{ label: "Back", run: () => setGroup("") }}
        actions={Array.from(group, (letter) => ({
          label: upper ? letter.toUpperCase() : letter,
          run: () => append(letter),
        }))}
      >
        <p>{draft || "Choose a letter."}</p>
      </Panel>
    );
  return (
    <Panel
      title={title}
      back={back}
      notice={op.notice || message}
      busy={op.busy}
      actions={[
        {
          label: "Save",
          run: () =>
            op.run(async () => {
              const patch =
                field === "displayName"
                  ? { displayName: draft.trim() }
                  : {
                      nameAliases: [
                        ...new Set(
                          draft
                            .split(",")
                            .map((name) => name.trim())
                            .filter(Boolean),
                        ),
                      ],
                    };
              await preferences.update(patch);
              const owner = prefs.profileId;
              if (
                owner &&
                !firebaseError &&
                getFirebase().auth.currentUser?.uid === owner
              ) {
                // Firestore queues profile edits offline. Its acknowledgement can arrive after reconnection.
                void updateDoc(
                  doc(getFirebase().db, "profiles", owner),
                  patch,
                ).catch(() =>
                  setMessage(
                    "Saved on this device. Profile sync failed. Reopen the name and save to retry.",
                  ),
                );
              }
              setMessage("Name settings saved.");
              setField(undefined);
            }, "Could not save the name. Try again."),
        },
        ...["abcdefg", "hijklmn", "opqrst", "uvwxyz"].map((letters) => ({
          label:
            letters[0]!.toUpperCase() + "–" + letters.at(-1)!.toUpperCase(),
          run: () => setGroup(letters),
        })),
        { label: "Space", run: () => append(" ") },
        { label: "Punctuation", run: () => setGroup(",-'.") },
        {
          label: upper ? "Use lowercase" : "Use uppercase",
          run: () => setUpper(!upper),
        },
        {
          label: "Delete character",
          run: () => setDraft(Array.from(draft).slice(0, -1).join("")),
        },
      ]}
    >
      {field === "nameAliases" && (
        <p>Separate each name or spelling with a comma.</p>
      )}
      {prefs.inputMethod === "pointer" ? (
        <NameField label={title} value={draft} change={setDraft} />
      ) : (
        <p aria-live="polite">{draft || "Choose letters to enter a name."}</p>
      )}
    </Panel>
  );
}
