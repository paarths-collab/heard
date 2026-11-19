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
    if (busy) return;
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
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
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
        <Button type="submit" className={styles.primary} disabled={busy}>
          Save phrase
        </Button>
        <Button onClick={close} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
