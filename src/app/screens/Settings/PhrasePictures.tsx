import { useState } from "react";
import { usePhrasePictures } from "../../components/usePhrasePictures";
import { usePhrases } from "../../components/usePhrases";
import { Panel, useOperation } from "./Panel";
import styles from "./settings.module.css";

const symbols = [
  ["🎧", "Headphones"],
  ["🥤", "Drink"],
  ["🛏️", "Bed"],
  ["👪", "Family"],
  ["📞", "Phone"],
  ["📚", "Books"],
  ["🎵", "Music"],
  ["✋", "Help"],
  ["👍", "Yes"],
  ["👎", "No"],
  ["💛", "Heart"],
  ["🚻", "Washroom"],
] as const;

export function PhrasePictures() {
  const { phrases, error } = usePhrases();
  const {
    store,
    appearance,
    picturesOnly,
    error: readError,
  } = usePhrasePictures();
  const [selected, setSelected] = useState<string>();
  const [choosingSymbol, setChoosingSymbol] = useState(false);
  const [choosingPhrase, setChoosingPhrase] = useState(false);
  const operation = useOperation();
  const phrase = phrases.find((item) => item.id === selected);
  const notice =
    operation.notice ||
    (readError
      ? "Could not load pictures on this device."
      : error
        ? "Could not load the phrase list."
        : "");
  const props = { busy: operation.busy, notice };
  if (!choosingPhrase) {
    return (
      <Panel
        {...props}
        title="Phrase pictures"
        actions={[
          { label: "Choose a phrase", run: () => setChoosingPhrase(true) },
          {
            label: picturesOnly
              ? "Show words with pictures"
              : "Show pictures only",
            run: () =>
              operation.run(
                () =>
                  store.save({ kind: "display", picturesOnly: !picturesOnly }),
                "Could not save the display setting.",
              ),
          },
        ]}
      >
        <p>
          Your paired relative can add photos. You can choose a symbol for a
          saved phrase. Phrases without a picture always show their words.
        </p>
      </Panel>
    );
  }
  if (!phrase) {
    return (
      <Panel
        {...props}
        title="Choose a phrase"
        back={{ label: "Back", run: () => setChoosingPhrase(false) }}
        actions={phrases.map((item) => ({
          id: item.id,
          label: item.text,
          run: () => {
            setSelected(item.id);
            setChoosingSymbol(false);
          },
        }))}
      >
        {!phrases.length && <p>No saved phrases yet.</p>}
      </Panel>
    );
  }
  const current = appearance(phrase);
  const back = {
    label: "Back",
    run: () => {
      if (choosingSymbol) setChoosingSymbol(false);
      else setSelected(undefined);
    },
  };
  if (choosingSymbol && !phrase.photo) {
    return (
      <Panel
        {...props}
        title="Choose a symbol"
        back={back}
        actions={symbols.map(([symbol, name]) => ({
          label: symbol + " " + name,
          run: () =>
            operation.run(async () => {
              await store.save({
                kind: "phrase",
                id: phrase.id,
                wording: phrase.text,
                picture: { symbol },
              });
              setChoosingSymbol(false);
            }, "Could not save the symbol."),
        }))}
      >
        <p>{phrase.text}</p>
      </Panel>
    );
  }
  return (
    <Panel
      {...props}
      title={phrase.text}
      back={back}
      actions={
        phrase.photo
          ? []
          : [
              { label: "Choose a symbol", run: () => setChoosingSymbol(true) },
              {
                label: "Restore default picture",
                run: () =>
                  operation.run(
                    () => store.remove(phrase.id),
                    "Could not restore the picture.",
                  ),
              },
            ]
      }
    >
      {current.photo ? (
        <img
          className={styles.photoPreview}
          src={current.photo}
          alt={phrase.text}
        />
      ) : (
        current.pictogram && (
          <span className={styles.symbolPreview}>{current.pictogram}</span>
        )
      )}
      {phrase.photo && (
        <p>Your relative manages this photo in the family dashboard.</p>
      )}
    </Panel>
  );
}
