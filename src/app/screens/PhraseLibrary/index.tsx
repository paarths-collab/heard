import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import type { InputMethod, Phrase, PhraseCategory } from "../../../contracts";
import { StatePanel } from "../../components/StatePanel";
import { TileSection, type Choice } from "../../components/TileSection";
import { usePhrasePictures } from "../../components/usePhrasePictures";
import { phraseChoices } from "../../components/phraseChoices";
import { usePhrases } from "../../components/usePhrases";
import { AppLayout } from "../../layout/AppLayout";
import { usePhrasePlayback } from "../../layout/phrasePlayback";
import { useInputMethod } from "../../layout/useInputMethod";
import { HelperControls } from "../Settings/Panel";

const categories: Record<PhraseCategory, string> = {
  essentials: "Essentials",
  daily: "Daily Needs",
  social: "Social",
  custom: "Custom",
};
const categoryIds = Object.keys(categories) as PhraseCategory[];

function Category({
  category,
  phrases,
  back,
  method,
  appearance,
}: {
  appearance: ReturnType<typeof usePhrasePictures>["appearance"];
  category: PhraseCategory;
  phrases: Phrase[];
  back?: Choice;
  method: InputMethod;
}) {
  const playback = usePhrasePlayback();
  const [requestedPage, setPage] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  const pageCount = Math.max(1, Math.ceil(phrases.length / 4));
  const page = Math.min(requestedPage, pageCount - 1);
  if (requestedPage !== page) setPage(page);
  const pagePhrases = phrases.slice(page * 4, page * 4 + 4);
  const phraseTiles = phraseChoices(pagePhrases, playback.select).map(
    (choice, i) => ({ ...choice, ...appearance(pagePhrases[i]!) }),
  );
  const pageChoices = [
    {
      id: "previous",
      label: "Previous",
      disabled: page === 0,
      onActivate: () => changePage(page - 1),
    },
    {
      id: "next",
      label: "Next",
      disabled: page + 1 >= pageCount,
      onActivate: () => changePage(page + 1),
    },
  ];
  function changePage(next: number) {
    setPage(next);
    setBrowsing(false);
  }
  const categoryLabel = categories[category];
  const pageLabel =
    pageCount > 1 ? `Page ${page + 1} of ${pageCount}` : undefined;
  if (back && browsing) {
    return (
      <TileSection
        key="pages"
        id={category + "-pages"}
        label={categoryLabel}
        method={method}
        choices={[...pageChoices, back]}
        back={{
          id: "return",
          label: "Back to phrases",
          onActivate: () => setBrowsing(false),
        }}
      >
        {pageLabel && <p>{pageLabel}</p>}
      </TileSection>
    );
  }
  const nav =
    back && pageCount > 1
      ? {
          id: "pages",
          label: "Page controls",
          onActivate: () => setBrowsing(true),
        }
      : back;
  return (
    <TileSection
      key={back ? page : "phrases"}
      id={"library-" + category}
      label={categoryLabel}
      back={nav}
      method={method}
      choices={
        back || pageCount === 1 ? phraseTiles : [...phraseTiles, ...pageChoices]
      }
    >
      {pageLabel && <p>{pageLabel}</p>}
      {!phrases.length && (
        <StatePanel state="ready" message="No saved phrases" />
      )}
    </TileSection>
  );
}

export default function PhraseLibrary() {
  const { appearance } = usePhrasePictures();
  const { phrases, error, retry } = usePhrases();
  const method = useInputMethod();
  const compact = true;
  const navigate = useNavigate();
  const [active, setActive] = useState<PhraseCategory | null>(null);
  const home = { id: "home", label: "Home", onActivate: () => navigate("/") };
  const back = {
    id: "categories",
    label: "Categories",
    onActivate: () => setActive(null),
  };
  function screen(content: ReactNode) {
    return (
      <HelperControls pointer={method === "pointer"}>
        <AppLayout method={method} title="Phrase Library" frame>
          {content}
        </AppLayout>
      </HelperControls>
    );
  }
  if (!method) return screen(<p role="status">Opening phrases…</p>);
  if (method && error && !phrases.length) {
    return screen(
      <TileSection
        id="library-error"
        label="Saved phrases"
        method={method}
        choices={[{ id: "retry", label: "Retry", onActivate: retry }, home]}
      >
        <p role="status">Could not load saved phrases.</p>
      </TileSection>,
    );
  }
  return screen(
    <>
      {error && <p role="status">Phrase updates are unavailable.</p>}
      {compact && !active && (
        <TileSection
          id="categories"
          label="Categories"
          method={method}
          back={home}
          choices={categoryIds.map((id) => ({
            id,
            label: categories[id],
            onActivate: () => setActive(id),
          }))}
        />
      )}
      {method &&
        categoryIds
          .filter((id) => !compact || active === id)
          .map((id) => (
            <Category
              key={id}
              category={id}
              appearance={appearance}
              phrases={phrases.filter((phrase) => phrase.category === id)}
              back={compact ? back : undefined}
              method={method}
            />
          ))}
      {method && !compact && (
        <TileSection
          id="library-navigation"
          method={method}
          label="Navigation"
          choices={
            error
              ? [home, { id: "retry", label: "Retry", onActivate: retry }]
              : [home]
          }
        />
      )}
    </>,
  );
}
