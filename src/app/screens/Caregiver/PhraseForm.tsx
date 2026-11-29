import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  PHRASE_CODE_PATTERN,
  type Phrase,
  type PhraseCategory,
  type PhraseRepo,
  type PhraseUpdate,
} from "../../../contracts/phrase";
import { Button, useControl } from "./controls";
import { accessDenied } from "./subscriptions";
import { resizePhoto } from "./phrasePhoto";
import styles from "./caregiver.module.css";

export const categories: Record<PhraseCategory, string> = {
  essentials: "Essentials",
  daily: "Daily needs",
  social: "Social",
  custom: "Custom",
};

interface Props {
  original?: Phrase;
  phrases: Phrase[];
  repo: PhraseRepo;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setError: (message: string) => void;
  close: () => void;
  deny: () => void;
}

export function PhraseForm({
  original,
  phrases,
  repo,
  busy,
  setBusy,
  setError,
  close,
  deny,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(original?.photo ?? null);
  const [preparing, setPreparing] = useState(false);
  const [source, setSource] = useState(original);
  const [code, setCode] = useState(original?.code ?? "");
  const [text, setText] = useState(original?.text ?? "");
  const [category, setCategory] = useState<PhraseCategory>(
    original?.category ?? "custom",
  );
  const [pinned, setPinned] = useState(original?.pinned ?? false);
  const codeField = useControl<HTMLInputElement>(
    "Shortcut code (optional)",
    busy,
  );
  const textField = useControl<HTMLTextAreaElement>("Phrase text", busy);
  const categoryField = useControl<HTMLSelectElement>("Category", busy);
  const pinField = useControl<HTMLInputElement>("Pinned", busy);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || preparing) return;
    const shortcut = code.trim();
    const phraseText = text.trim();
    if (!phraseText || phraseText.length > 200)
      return setError("Enter phrase text between 1 and 200 characters.");
    if (shortcut && !PHRASE_CODE_PATTERN.test(shortcut))
      return setError("Use q followed by one or two digits, such as q5.");
    if (
      shortcut &&
      phrases.some((p) => p.id !== source?.id && p.code === shortcut)
    ) {
      return setError(
        `Shortcut ${shortcut} is already in use. Choose another code.`,
      );
    }
    if (source && !phrases.some((p) => p.id === source.id))
      return setError(
        "This phrase was removed or its code changed. Cancel and reopen it from the list.",
      );
    setError("");
    setBusy(true);
    let renamed = false;
    try {
      if (source) {
        const changes: PhraseUpdate = {};
        if (phraseText !== source.text) changes.text = phraseText;
        if (category !== source.category) changes.category = category;
        if (pinned !== source.pinned) changes.pinned = pinned;
        if (photo !== (source.photo ?? null)) changes.photo = photo;
        let id = source.id;
        if (shortcut !== (source.code ?? "")) {
          const moved = await repo.renameCode(id, shortcut || null);
          if (!mounted.current) return;
          renamed = true;
          // Retain the new ID if saving the other fields fails and is retried.
          setSource({ ...source, id: moved.id, code: moved.code });
          id = moved.id;
        }
        if (Object.keys(changes).length) await repo.update(id, changes);
      } else {
        await repo.create({
          ...(shortcut && { code: shortcut }),
          ...(photo ? { photo } : {}),
          text: phraseText,
          category,
          pinned,
          displayOrder: (phrases.at(-1)?.displayOrder ?? -1) + 1,
        });
      }
      close();
    } catch (cause) {
      if (accessDenied(cause)) deny();
      else if (
        cause instanceof Error &&
        /code already used/i.test(cause.message)
      ) {
        setError(
          `Shortcut ${shortcut} is already in use. Choose another code.`,
        );
      } else
        setError(
          renamed
            ? "The code changed. Try saving the other changes again."
            : "Could not save the phrase. Check your connection and try again.",
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => void submit(event)}
      // Edits in progress hold back an automatic app update.
      data-unsaved={
        code !== (original?.code ?? "") ||
        text !== (original?.text ?? "") ||
        category !== (original?.category ?? "custom") ||
        pinned !== (original?.pinned ?? false) ||
        photo !== (original?.photo ?? null)
      }
    >
      <h2>{original ? "Edit phrase" : "New phrase"}</h2>
      <label className={styles.field}>
        Phrase text
        <textarea
          {...textField}
          required
          maxLength={200}
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <label className={styles.field}>
        Shortcut code (optional)
        <input
          {...codeField}
          value={code}
          placeholder="q5"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <label className={styles.field}>
        Category
        <select
          {...categoryField}
          value={category}
          onChange={(event) =>
            setCategory(event.target.value as PhraseCategory)
          }
        >
          {Object.entries(categories).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <fieldset disabled={busy || preparing}>
        <legend>Picture on the communication board</legend>
        {photo && (
          <img
            src={photo}
            alt="Phrase preview"
            width="96"
            height="96"
            style={{ objectFit: "contain" }}
          />
        )}
        <input
          hidden
          ref={fileInput}
          aria-label="Phrase photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setPreparing(true);
            setError("");
            try {
              const prepared = await resizePhoto(file);
              if (mounted.current) setPhoto(prepared);
            } catch {
              if (mounted.current)
                setError("Choose a JPEG, PNG or WebP photo under 12 MB.");
            } finally {
              if (mounted.current) setPreparing(false);
            }
          }}
        />
        <Button
          disabled={busy || preparing}
          onClick={() => fileInput.current?.click()}
        >
          {photo ? "Replace photo" : "Choose photo"}
        </Button>
        {photo && (
          <Button disabled={busy || preparing} onClick={() => setPhoto(null)}>
            Remove photo
          </Button>
        )}
        <p>
          {preparing
            ? "Preparing picture…"
            : "Save the phrase to share its picture with your relative."}
        </p>
      </fieldset>
      <label className={styles.check}>
        <input
          {...pinField}
          type="checkbox"
          checked={pinned}
          onChange={(event) => setPinned(event.target.checked)}
        />
        Pinned
      </label>
      {pinned &&
        phrases.filter((p) => p.id !== source?.id && p.pinned).length >= 4 && (
          <p role="status">Home shows only the first four pinned phrases.</p>
        )}
      <div className={styles.actions}>
        <Button
          type="submit"
          className={styles.primary}
          disabled={busy || preparing}
        >
          Save phrase
        </Button>
        <Button onClick={close} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
