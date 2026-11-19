import { useEffect, useMemo, useState } from "react";
import type { SnapshotMetadata } from "firebase/firestore";
import type { Phrase, PhraseCategory } from "../../../contracts/phrase";
import { createPhraseRepo, usePhrases } from "../../../firebase";
import { accessDenied, removedMessage, watchSync } from "./subscriptions";
import { categories, PhraseForm } from "./PhraseForm";
import { Button } from "./controls";
import styles from "./caregiver.module.css";

export function PhraseManager({ profileId }: { profileId: string }) {
  const repo = useMemo(() => createPhraseRepo(profileId), [profileId]);
  const { phrases, error, loading } = usePhrases(repo);
  const [metadata, setMetadata] = useState<SnapshotMetadata>();
  const [syncError, setSyncError] = useState<Error>();
  const [offline, setOffline] = useState(!navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<Phrase | "new" | null>(null);
  const [deleting, setDeleting] = useState<string>();
  useEffect(() => watchSync(profileId, setMetadata, setSyncError), [profileId]);
  useEffect(() => {
    const change = () => setOffline(!navigator.onLine);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    return () => {
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, []);

  if (denied || accessDenied(error) || accessDenied(syncError))
    return <p role="alert">{removedMessage}</p>;
  if (error || syncError)
    return <p role="alert">Could not load phrases. Reload to try again.</p>;
  if (loading || !metadata) return <p role="status">Loading phrases…</p>;

  async function change(write: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await write();
      setDeleting(undefined);
    } catch (cause) {
      if (accessDenied(cause)) setDenied(true);
      else
        setNotice(
          "Could not save the change. Check your connection and try again.",
        );
    } finally {
      setBusy(false);
    }
  }

  function move(phrase: Phrase, neighbor: Phrase) {
    // Swap the two category neighbors in the full sequence used by Home.
    const ids = phrases.map((p) =>
      p.id === phrase.id
        ? neighbor.id
        : p.id === neighbor.id
          ? phrase.id
          : p.id,
    );
    void change(() => repo.reorder(ids));
  }

  function open(phrase: Phrase | "new" | null) {
    setNotice("");
    setDeleting(undefined);
    setEditor(phrase);
  }

  return (
    <>
      <p role="status" className={styles.sync}>
        {offline || metadata.fromCache || metadata.hasPendingWrites
          ? "Waiting for connection"
          : busy
            ? "Saving…"
            : notice
              ? "Change was not saved"
              : editor
                ? ""
                : "Saved"}
      </p>
      {notice && <p role="alert">{notice}</p>}
      {editor ? (
        <PhraseForm
          original={editor === "new" ? undefined : editor}
          phrases={phrases}
          repo={repo}
          busy={busy}
          setBusy={setBusy}
          setError={setNotice}
          close={() => open(null)}
          deny={() => setDenied(true)}
        />
      ) : (
        <>
          <div className={styles.bar}>
            <h2>Saved phrases</h2>
            <Button
              className={styles.primary}
              disabled={busy}
              onClick={() => open("new")}
            >
              Add phrase
            </Button>
          </div>
          {phrases.filter((p) => p.pinned).length > 4 && (
            <p role="status">Home shows only the first four pinned phrases.</p>
          )}
          {!phrases.length && <p>No phrases yet.</p>}
          {(Object.keys(categories) as PhraseCategory[]).map((category) => {
            const group = phrases.filter((p) => p.category === category);
            if (!group.length) return null;
            return (
              <section key={category} aria-label={categories[category]}>
                <h3>{categories[category]}</h3>
                <ul className={styles.list}>
                  {group.map((phrase, index) => (
                    <li key={phrase.id} className={styles.row}>
                      <div>
                        <strong>{phrase.text}</strong>
                        <div className={styles.details}>
                          <span>{phrase.code || "No code"}</span>
                          <span>{phrase.pinned ? "Pinned" : "Unpinned"}</span>
                        </div>
                      </div>
                      {deleting === phrase.id ? (
                        <div>
                          <p>Delete this phrase?</p>
                          <div className={styles.actions}>
                            <Button
                              disabled={busy}
                              onClick={() =>
                                void change(() => repo.remove(phrase.id))
                              }
                            >
                              Confirm delete
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() => setDeleting(undefined)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className={styles.actions}>
                          <Button
                            disabled={busy || index === 0}
                            aria-label={`Move ${phrase.text} up`}
                            onClick={() => move(phrase, group[index - 1]!)}
                          >
                            Up
                          </Button>
                          <Button
                            disabled={busy || index + 1 >= group.length}
                            aria-label={`Move ${phrase.text} down`}
                            onClick={() => move(phrase, group[index + 1]!)}
                          >
                            Down
                          </Button>
                          <Button
                            disabled={busy}
                            aria-label={`Edit ${phrase.text}`}
                            onClick={() => open(phrase)}
                          >
                            Edit
                          </Button>
                          <Button
                            disabled={busy}
                            aria-label={`Delete ${phrase.text}`}
                            onClick={() => setDeleting(phrase.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
