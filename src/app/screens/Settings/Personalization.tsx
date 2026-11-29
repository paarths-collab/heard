import { useState } from "react";
import { useSelectable } from "../../../accessibility/components";
import type { CommunicationProfile } from "../../../contracts/storage";
import {
  communicationProfile,
  MAX_PERSONAL_NOTES,
  styleLabels,
} from "../../../communication/predict/personalization";
import { useServices } from "../../services/ServicesProvider";
import { Panel, usePage, usePreferenceChange } from "./Panel";
import { GetToKnowMe } from "./GetToKnowMe";
import styles from "./settings.module.css";

type Note = CommunicationProfile["notes"][number];
type Draft = {
  step: "cues" | "text" | "confirm";
  kind: Note["kind"];
  cues: string;
  text: string;
};

/** Helpers draft text; registered confirmation controls remain patient-accessible. */
function NoteField({
  label,
  value,
  limit,
  onChange,
}: {
  label: string;
  value: string;
  limit: number;
  onChange(value: string): void;
}) {
  const { ref } = useSelectable<HTMLTextAreaElement>({
    id: "settings-" + label + "/field",
    sectionId: "settings-" + label,
    label,
    onActivate: () => ref.current?.focus(),
  });
  return (
    <label className={styles.noteField}>
      {label}
      <textarea
        ref={ref}
        maxLength={limit}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

/** Saves an edit to the latest stored profile, so concurrent edits are not lost. */
function useProfileSave() {
  const { preferences } = useServices();
  const change = usePreferenceChange();
  const save = (
    edit: (current: CommunicationProfile) => CommunicationProfile,
    done?: () => void,
  ) =>
    change.run(async () => {
      const current = communicationProfile(
        (await preferences.get()).communicationProfile,
      );
      await preferences.update({
        communicationProfile: communicationProfile(edit(current)),
      });
      done?.();
    }, "Could not save personalization. Please retry.");
  return { save, busy: change.busy, notice: change.notice };
}

export function Personalization() {
  const { prefs } = usePage();
  const profile = communicationProfile(prefs.communicationProfile);
  const [page, setPage] = useState<
    "home" | "style" | "notes" | "kind" | "sharing" | "allow" | "welcome"
  >("home");
  const [draft, setDraft] = useState<Draft>();
  const [reading, setReading] = useState<string>();
  const [removing, setRemoving] = useState(false);
  const back = (target: typeof page) => ({
    label: "Back",
    run: () => setPage(target),
  });
  const { save, ...common } = useProfileSave();
  const note = profile.notes.find((item) => item.id === reading);

  if (draft) {
    const title =
      draft.step === "cues"
        ? "When is it relevant?"
        : draft.step === "text"
          ? "What should I remember?"
          : "Remember this about you?";
    return (
      <Panel
        title={title}
        {...common}
        hideNavigation
        actions={[
          {
            label:
              draft.step === "confirm" ? "Remember this" : "Review next step",
            disabled: !(draft.step === "cues"
              ? draft.cues.trim()
              : draft.text.trim()),
            run: () => {
              if (draft.step !== "confirm") {
                setDraft({
                  ...draft,
                  step: draft.step === "cues" ? "text" : "confirm",
                });
                return;
              }
              return save(
                (current) => ({
                  ...current,
                  notes: [
                    ...current.notes,
                    {
                      id: crypto.randomUUID(),
                      kind: draft.kind,
                      cues: draft.cues,
                      text: draft.text,
                    },
                  ],
                }),
                () => {
                  setDraft(undefined);
                  setPage("notes");
                },
              );
            },
          },
          { label: "Cancel", run: () => setDraft(undefined) },
        ]}
      >
        {/* Typed notes are not lost to an automatic app update. */}
        <span hidden data-unsaved={!!(draft.cues.trim() || draft.text.trim())} />
        {draft.step === "confirm" ? (
          <>
            <p>
              {draft.kind === "routine" ? "Routine" : "Preference"} ·{" "}
              {draft.cues}
            </p>
            <p>
              <strong>{draft.text}</strong>
            </p>
            <p>
              Ask the communicator to confirm. This is a suggestion cue, never a
              decision for them.
            </p>
          </>
        ) : (
          <>
            <p>
              A relative can type. The communicator confirms before anything is
              remembered.
            </p>
            <NoteField
              key={draft.step}
              label={title}
              value={draft.step === "cues" ? draft.cues : draft.text}
              limit={draft.step === "cues" ? 60 : 120}
              onChange={(value) =>
                setDraft({
                  ...draft,
                  [draft.step === "cues" ? "cues" : "text"]: value,
                })
              }
            />
            <p>
              {draft.step === "cues"
                ? "Example: tea, water, drink. Matching words select relevant notes."
                : "Example: I prefer tea without sugar."}
            </p>
          </>
        )}
      </Panel>
    );
  }
  if (note)
    return (
      <Panel
        title={removing ? "Forget this note?" : "Your confirmed note"}
        {...common}
        back={{
          label: removing ? "Cancel" : "Back",
          run: () => {
            if (removing) setRemoving(false);
            else setReading(undefined);
          },
        }}
        actions={[
          {
            label: removing ? "Confirm forget note" : "Forget note",
            run: () =>
              removing
                ? save(
                    (current) => ({
                      ...current,
                      notes: current.notes.filter(
                        (item) => item.id !== note.id,
                      ),
                    }),
                    () => {
                      setReading(undefined);
                      setRemoving(false);
                    },
                  )
                : setRemoving(true),
          },
        ]}
      >
        <p>
          {note.kind === "routine" ? "Routine" : "Preference"} · Relevant to:{" "}
          {note.cues}
        </p>
        <p>
          <strong>{note.text}</strong>
        </p>
        <p>Confirmed by you. Stored on this device for this account.</p>
      </Panel>
    );
  if (page === "welcome")
    return (
      <GetToKnowMe
        profile={profile}
        save={save}
        {...common}
        onClose={() => setPage("home")}
      />
    );
  if (page === "kind")
    return (
      <Panel
        title="Add a personal note"
        {...common}
        back={back("notes")}
        actions={(["preference", "routine"] as const).map((kind) => ({
          label: kind === "routine" ? "Routine" : "Preference",
          run: () => setDraft({ step: "cues", kind, cues: "", text: "" }),
        }))}
      >
        <p>Only add what the communicator wants remembered.</p>
      </Panel>
    );
  if (page === "notes")
    return (
      <Panel
        title="Your confirmed notes"
        {...common}
        back={back("home")}
        actions={[
          {
            label: "Add a note",
            disabled: profile.notes.length >= MAX_PERSONAL_NOTES,
            run: () => setPage("kind"),
          },
          ...profile.notes.map((item) => ({
            id: item.id,
            label:
              item.text.length > 48 ? item.text.slice(0, 45) + "…" : item.text,
            run: () => setReading(item.id),
          })),
        ]}
      >
        <p>
          {profile.notes.length} of {MAX_PERSONAL_NOTES} notes. Review a note to
          forget it. To change one, forget it and confirm a new note.
        </p>
      </Panel>
    );
  if (page === "style")
    return (
      <Panel
        title="Your reply style"
        {...common}
        back={back("home")}
        actions={(
          Object.keys(styleLabels) as CommunicationProfile["style"][]
        ).map((style) => ({
          label: styleLabels[style],
          run: () => save((current) => ({ ...current, style })),
        }))}
      >
        <p>
          Current style: <strong>{styleLabels[profile.style]}</strong>. Brief
          asks for 2–5 words; Warm asks for short, polite replies. You always
          choose what to say.
        </p>
      </Panel>
    );
  if (page === "allow")
    return (
      <Panel
        title="Share personalization with cloud AI?"
        {...common}
        hideNavigation
        actions={[
          {
            label: "Allow cloud personalization",
            disabled:
              prefs.privacyMode === "private" || !prefs.consent.cloudText,
            run: () =>
              save(
                (current) => ({ ...current, shareWithCloud: true }),
                () => setPage("sharing"),
              ),
          },
          { label: "Cancel", run: () => setPage("sharing") },
        ]}
      >
        <p>
          Google’s AI may receive your chosen reply style, up to three relevant
          confirmed notes and your context memory (a short summary of your
          confirmed notes, replies you often choose and common topics),
          alongside the usual question context. None of it is stored in
          Firestore.
        </p>
        <p>
          Requires cloud-text permission. You can turn this off at any time.
        </p>
      </Panel>
    );
  if (page === "sharing")
    return (
      <Panel
        title="Personalization privacy"
        {...common}
        back={back("home")}
        actions={[
          {
            label: profile.shareWithCloud
              ? "Stop sharing personalization"
              : "Share personalization with cloud AI",
            disabled:
              !profile.shareWithCloud &&
              (prefs.privacyMode === "private" || !prefs.consent.cloudText),
            run: () =>
              profile.shareWithCloud
                ? save((current) => ({ ...current, shareWithCloud: false }))
                : setPage("allow"),
          },
        ]}
      >
        <p>
          {profile.shareWithCloud
            ? "Cloud sharing is allowed only while cloud-text permission is also on."
            : "Notes and style are used by device-only AI. Cloud and hybrid prompts omit them until you separately allow sharing."}
        </p>
        <p>
          Guest notes last for this session. Signed-in notes stay on this
          device, separated by account.
        </p>
      </Panel>
    );
  return (
    <Panel
      title="Personalization"
      {...common}
      actions={[
        { label: "Get to know me", run: () => setPage("welcome") },
        { label: "Reply style", run: () => setPage("style") },
        { label: "Preferences and routines", run: () => setPage("notes") },
        { label: "Personalization privacy", run: () => setPage("sharing") },
      ]}
    >
      <p>
        Your words, your choices. Style:{" "}
        <strong>{styleLabels[profile.style]}</strong> · {profile.notes.length}{" "}
        confirmed {profile.notes.length === 1 ? "note" : "notes"}.
      </p>
      <p>
        {prefs.historyEnabled
          ? "Relevant replies you select can reappear with a selection count."
          : "Reply learning is off."}{" "}
        Merely showing a suggestion teaches nothing.
      </p>
    </Panel>
  );
}

/** Optional last step of first-run setup; finishing the guide finishes setup. */
export function SetupGetToKnowMe({ next }: { next(): void }) {
  const { prefs } = usePage();
  const { save, ...common } = useProfileSave();
  const [started, setStarted] = useState(false);
  if (started)
    return (
      <GetToKnowMe
        profile={communicationProfile(prefs.communicationProfile)}
        save={save}
        {...common}
        onClose={next}
      />
    );
  return (
    <Panel
      title="Get to know me"
      actions={[{ label: "Start Get to know me", run: () => setStarted(true) }]}
    >
      <p>
        Two minutes, one choice per question: your reply style and a few things
        you like. Replies then sound more like you from the first conversation.
      </p>
      <p>Optional. Skip it now and find it later in Settings, Personalization.</p>
    </Panel>
  );
}
