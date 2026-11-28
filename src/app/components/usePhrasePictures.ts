import { useContext, useEffect, useState } from "react";
import type { Phrase } from "../../contracts";
import type { PictureEntry } from "../../storage/phrasePictures";
import { PhrasePicturesContext } from "../services/ServicesProvider";

const defaults = new Map([
  ["I want to go to the washroom.", "🚻"],
  ["Please adjust my pillow.", "🛏️"],
  ["I need help.", "✋"],
  ["Thank you.", "💛"],
  ["Yes", "👍"],
  ["No", "👎"],
]);

export function usePhrasePictures() {
  const store = useContext(PhrasePicturesContext);
  if (!store) throw new Error("Missing account picture store.");
  const [entries, setEntries] = useState<PictureEntry[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let revision = 0;
    function refresh() {
      const current = ++revision;
      void store!.list().then(
        (next) => {
          if (current === revision) {
            setEntries(next);
            setError(false);
          }
        },
        () => {
          if (current === revision) setError(true);
        },
      );
    }
    const off = store.subscribe(refresh);
    refresh();
    return () => {
      ++revision;
      off();
    };
  }, [store]);
  const picturesOnly = entries.some(
    (item) => item.kind === "display" && item.picturesOnly,
  );
  function appearance(phrase: Pick<Phrase, "id" | "text" | "photo">) {
    const custom = entries.find(
      (item) =>
        item.kind === "phrase" &&
        item.id === phrase.id &&
        item.wording === phrase.text,
    );
    const picture = custom?.kind === "phrase" ? custom.picture : undefined;
    const photo = phrase.photo ?? (picture && "photo" in picture ? picture.photo : undefined);
    const pictogram =
      picture && "symbol" in picture
        ? picture.symbol
        : defaults.get(phrase.text);
    return {
      photo,
      pictogram: pictogram ?? (photo ? undefined : "💬"),
      hideCaption: picturesOnly && Boolean(photo || pictogram),
    };
  }
  return { store, picturesOnly, appearance, error };
}
