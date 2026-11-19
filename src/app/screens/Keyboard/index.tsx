import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { keyboardSession } from "../../../communication/keyboard/session";
import type { InputMethod } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";
import { KeyboardSection, type KeyTile } from "./KeyboardSection";
import { useKeyboardCandidates } from "./useKeyboardCandidates";
import { useKeyboardPreferences } from "./useKeyboardPreferences";
import { SourceBadge, sourceLabels } from "./abbreviation/SourceBadge";
import abbreviationStyles from "./abbreviation/abbreviation.module.css";
import styles from "./keyboard.module.css";

const alphabet = ["ABCDEFG", "HIJKLMN", "OPQRST", "UVWXYZ"];
const digitGroups = ["012", "345", "678", "9"];
const rowNames = ["Predictions", "Letters", "Editing", "Actions"] as const;
type RowName = (typeof rowNames)[number];
type Panel =
  | { kind: "main" }
  | { kind: "row"; row: RowName }
  | { kind: "group"; letters: string }
  | { kind: "numbers" }
  | { kind: "characters"; characters: string; group?: string }
  | { kind: "lastPrediction" };

function range(chars: string) {
  return chars.length === 1 ? chars : chars[0] + "–" + chars.at(-1);
}

export default function Keyboard() {
  const prefs = useKeyboardPreferences();
  return (
    <div className={styles.keyboard}>
      <h1>Keyboard</h1>
      {prefs && (
        <Keys
          key={prefs.inputMethod + prefs.fourTargetLayout[prefs.inputMethod]}
          method={prefs.inputMethod}
          compact={
            prefs.inputMethod === "gaze" ||
            prefs.fourTargetLayout[prefs.inputMethod]
          }
          learn={prefs.historyEnabled}
        />
      )}
    </div>
  );
}

function Keys({
  method,
  compact,
  learn,
}: {
  method: InputMethod;
  compact: boolean;
  learn: boolean;
}) {
  const services = useServices();
  const { selection } = services;
  const navigate = useNavigate();
  const session = keyboardSession(services);
  const { text, status, speaking, historyRevision } = useSyncExternalStore(
    session.subscribe,
    session.snapshot,
  );
  const composition = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = composition.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [text]);
  const { candidates, predict, pending, waiting, message } =
    useKeyboardCandidates(text, learn, historyRevision);
  const [panel, setPanel] = useState<Panel>({ kind: "main" });
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(candidates.length / 4));
  const start = (page % pages) * 4;

  function main() {
    selection.exitSection();
    setPanel({ kind: "main" });
  }
  function compose(value: string) {
    session.compose(value);
    setPage(0);
    main();
  }
  function key(label: string, activate: () => void, disabled = false): KeyTile {
    return { label, activate, disabled };
  }
  const back = key("Back", main);
  function characters(chars: string, group?: string) {
    if (chars.length === 1) compose(text + chars.toLowerCase());
    else setPanel({ kind: "characters", characters: chars, group });
  }

  const predictions = Array.from({ length: 4 }, (_, i) => {
    const candidate = candidates[start + i];
    if (!candidate) return key("No suggestion", () => {}, true);
    const tile = key(candidate.label, () => compose(candidate.text));
    if (candidate.source) {
      const { origin, latencyMs } = candidate.source;
      tile.label += " · " + sourceLabels[origin];
      tile.content = (
        <>
          {candidate.text}
          <SourceBadge source={origin} latencyMs={latencyMs} />
        </>
      );
    }
    return tile;
  });
  const rows: Record<RowName, KeyTile[]> = {
    Predictions: predictions,
    Letters: alphabet.map((letters) =>
      key(range(letters), () => setPanel({ kind: "group", letters })),
    ),
    Editing: [
      key("Space", () => compose(text + " ")),
      key(
        "Delete",
        () => compose(Array.from(text).slice(0, -1).join("")),
        !text,
      ),
      key("Numbers", () => setPanel({ kind: "numbers" })),
      key(
        "Speak",
        () => {
          void session.speak(services, learn);
          main();
        },
        !text.trim() || speaking,
      ),
    ],
    Actions: [
      key("Home", () => navigate("/")),
      key("Phrases", () => navigate("/phrases")),
      key("Clear", () => compose(""), !text),
      key(
        pages === 1 && predict ? "Predict" : "More Suggestions",
        () => {
          if (pages === 1 || waiting) predict?.();
          setPage((current) => (current + 1) % pages);
          main();
        },
        pages === 1 && (!predict || pending === true),
      ),
    ],
  };

  function section(
    id: string,
    label: string,
    tiles: KeyTile[],
    single: boolean,
    goBack = main,
  ) {
    const sectionId = "keyboard-" + id;
    return (
      <KeyboardSection
        key={sectionId}
        id={sectionId}
        label={label}
        tiles={tiles}
        method={method}
        panel={single}
        count={() => {
          session.selections++;
        }}
        back={goBack}
      />
    );
  }

  function showPanel() {
    switch (panel.kind) {
      case "main":
        if (method === "gaze" || method === "head") {
          return section(
            "rows",
            "Choose a row",
            rowNames.map((row) =>
              key(row, () => setPanel({ kind: "row", row })),
            ),
            true,
          );
        }
        return rowNames.map((row) => section(row, row, rows[row], false));
      case "row": {
        const tiles = [...rows[panel.row]];
        if (panel.row === "Predictions") {
          // A full prediction row still needs an escape without accepting a sentence.
          tiles[3] = tiles[3]!.disabled
            ? back
            : key("More", () => setPanel({ kind: "lastPrediction" }));
        }
        return section("row-" + panel.row, panel.row, tiles, true);
      }
      case "lastPrediction":
        return section("fourth", "Predictions", [predictions[3]!, back], true);
      case "group": {
        const { letters } = panel;
        const choices = compact ? letters.match(/.{1,3}/g)! : [...letters];
        return section(
          letters,
          range(letters),
          [
            ...choices.map((chars) =>
              key(range(chars), () => characters(chars, letters)),
            ),
            back,
          ],
          true,
        );
      }
      case "numbers":
        return section(
          "numbers",
          "Numbers",
          digitGroups.map((chars) =>
            key(range(chars), () => characters(chars)),
          ),
          true,
        );
      case "characters": {
        const { characters: chars, group } = panel;
        const goBack = group
          ? () => setPanel({ kind: "group", letters: group })
          : main;
        return section(
          chars,
          range(chars),
          [
            ...[...chars].map((char) =>
              key(char, () => compose(text + char.toLowerCase())),
            ),
            key("Back", goBack),
          ],
          true,
          goBack,
        );
      }
    }
  }
  return (
    <>
      <div
        ref={composition}
        className={styles.composition}
        role="region"
        aria-label="Composition"
        aria-live="polite"
      >
        {text || <span className={styles.placeholder}>Your message</span>}
      </div>
      <p
        className={styles.status + " " + abbreviationStyles.status}
        role="status"
      >
        {status || message}
      </p>
      {showPanel()}
    </>
  );
}
