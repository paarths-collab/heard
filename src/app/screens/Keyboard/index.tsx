import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { keyboardSession } from "../../../communication/keyboard/session";
import {
  digitGroups,
  letterGroups,
  visibleKeys,
} from "../../../communication/keyboard/groups";
import { PHRASE_CODE_PATTERN, type InputMethod } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";
import { KeyboardSection, type KeyTile } from "./KeyboardSection";
import { useReplyWords } from "./useReplyWords";
import { useKeyboardCandidates } from "./useKeyboardCandidates";
import { useKeyboardPreferences } from "./useKeyboardPreferences";
import { SourceBadge, sourceLabels } from "./abbreviation/SourceBadge";
import abbreviationStyles from "./abbreviation/abbreviation.module.css";
import { useListening } from "../../../listening";
import { ListeningSlot } from "../../layout/ListeningSlot";
import styles from "./keyboard.module.css";
import { textPages } from "../../components/PagedText";
import { FrameContext } from "../../layout/FrameContext";
import { useWideFrame } from "../../layout/useWideFrame";
import { usePhrasePlayback } from "../../layout/phrasePlayback";
import { HelperControls } from "../Settings/Panel";

type RowName = "Predictions" | "Letters" | "Editing" | "Actions";
type Panel =
  | { kind: "main" | "tools" | "review" }
  | { kind: "read"; page: number }
  | { kind: "words"; offset: number }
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
  const wide = useWideFrame();
  const services = useServices();
  const { state } = useListening(services);
  const subscribe = useCallback((notify: () => void) => services.conversation.subscribe(notify), [services]);
  const conversation = useSyncExternalStore(subscribe, () => services.conversation.getState());
  const [params] = useSearchParams();
  const entry = params.get("keys") ?? "";
  return (
    <HelperControls pointer={prefs?.inputMethod === "pointer"}>
      <FrameContext.Provider value={true}>
        <div className={styles.keyboard} data-frame="true">
          <h1>Keyboard</h1>
          {state.status === "writing" && <ListeningSlot />}
          {prefs && (
            <Keys
              entry={entry}
              question={
                params.get("reply") === "words"
                  ? (conversation.lastQuestion?.text ?? state.latestQuestion ?? "")
                  : ""
              }
              policy={prefs.privacyMode + "/" + prefs.consent.cloudText}
              key={
                prefs.inputMethod +
                prefs.fourTargetLayout[prefs.inputMethod] +
                entry
              }
              method={prefs.inputMethod}
              compact={
                !wide ||
                prefs.inputMethod === "gaze" ||
                prefs.fourTargetLayout[prefs.inputMethod]
              }
              learn={prefs.historyEnabled}
            />
          )}
        </div>
      </FrameContext.Provider>
    </HelperControls>
  );
}

function Keys({
  entry,
  question,
  policy,
  method,
  compact,
  learn,
}: {
  entry: string;
  question: string;
  policy: string;
  method: InputMethod;
  compact: boolean;
  learn: boolean;
}) {
  const services = useServices();
  const navigate = useNavigate();
  const playback = usePhrasePlayback();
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
  const composingReply = Boolean(question) && !/^q\d*$/i.test(text);
  const regular = useKeyboardCandidates(
    composingReply ? "" : text,
    learn,
    historyRevision,
  );
  const words = useReplyWords(composingReply ? question : "", text, policy);
  const { candidates, message } = composingReply ? words : regular;
  const { predict, pending, waiting } = regular;
  const [panel, setPanel] = useState<Panel>(() => {
    if (entry === "numbers") return { kind: "numbers" };
    if (entry === "letters") return { kind: "row", row: "Letters" };
    if (letterGroups.includes(entry)) return { kind: "group", letters: entry };
    return { kind: "main" };
  });
  const [replacement, setReplacement] = useState<{
    start: number;
    end: number;
    value: string;
  }>();
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(candidates.length / 4));
  const start = (page % pages) * 4;

  function main() {
    setPanel({ kind: "main" });
  }
  function compose(value: string) {
    session.compose(value);
    setPage(0);
    main();
  }
  function appendCharacter(char: string) {
    if (replacement) {
      setReplacement({
        ...replacement,
        value: replacement.value + char.toLowerCase(),
      });
      main();
    } else compose(text + char.toLowerCase());
  }
  function key(label: string, activate: () => void, disabled = false): KeyTile {
    return { label, activate, disabled };
  }
  function groupKey(chars: string, activate: () => void): KeyTile {
    const group = letterGroups.findIndex((letters) =>
      letters.includes(chars[0]!),
    );
    return {
      label: range(chars),
      content: <span data-key-family={group}>{visibleKeys(chars)}</span>,
      activate,
    };
  }
  const back = key("Back", main);
  function characters(chars: string, group?: string) {
    if (chars.length === 1) appendCharacter(chars);
    else setPanel({ kind: "characters", characters: chars, group });
  }

  const predictions = Array.from({ length: 4 }, (_, i) => {
    const candidate = candidates[start + i];
    if (!candidate) return key("No suggestion", () => {}, true);
    const tile = key(candidate.label, () => {
      compose(candidate.text);
      if (candidate.source && candidate.text.includes(" "))
        setPanel({ kind: "review" });
    });
    if (candidate.detail) {
      tile.content = (
        <>
          {candidate.label}
          <small>{candidate.detail}</small>
        </>
      );
    }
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
    Letters: letterGroups.map((letters) =>
      groupKey(letters, () => setPanel({ kind: "group", letters })),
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
          void session.speak(services, playback.speakTyped, learn, question || undefined);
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
        expanded={panel.kind === "group" && !compact}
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
      case "review":
        return section(
          "review",
          "Review your sentence",
          [
            rows.Editing[3]!,
            key("Change a word", () => setPanel({ kind: "words", offset: 0 })),
            key("Keyboard", main),
          ],
          true,
        );
      case "words": {
        const words = Array.from(
          text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu),
        );
        const offset = panel.offset;
        const size = words.length > 3 ? 2 : 3;
        const tiles = words.slice(offset, offset + size).map((match, i) =>
          key(offset + i + 1 + ". " + match[0], () => {
            setReplacement({
              start: match.index!,
              end: match.index! + match[0].length,
              value: "",
            });
            main();
          }),
        );
        if (words.length > 3)
          tiles.push(
            key("More words", () =>
              setPanel({
                kind: "words",
                offset: offset + size >= words.length ? 0 : offset + size,
              }),
            ),
          );
        const review = () => setPanel({ kind: "review" });
        return section(
          "words-" + offset,
          "Choose a word to change",
          [...tiles, key("Back", review)],
          true,
          review,
        );
      }
      case "read": {
        const chunks = textPages(text);
        const page = Math.min(panel.page, chunks.length - 1);
        return (
          <>
            <p className={styles.reading}>{chunks[page]}</p>
            {section(
              "read",
              `Message · Part ${page + 1} of ${chunks.length}`,
              [
                key(
                  "Previous text",
                  () => setPanel({ kind: "read", page: page - 1 }),
                  page === 0,
                ),
                key(
                  "Next text",
                  () => setPanel({ kind: "read", page: page + 1 }),
                  page + 1 === chunks.length,
                ),
                rows.Editing[3]!,
                back,
              ],
              true,
            )}
          </>
        );
      }
      case "tools":
        return section(
          "tools",
          "Message controls",
          [
            key("Editing", () => setPanel({ kind: "row", row: "Editing" })),
            key("Actions", () => setPanel({ kind: "row", row: "Actions" })),
            key(
              "Read message",
              () => setPanel({ kind: "read", page: 0 }),
              !text,
            ),
            back,
          ],
          true,
        );
      case "main": {
        const letters = key("Letters", () =>
          setPanel({ kind: "row", row: "Letters" }),
        );
        const numberKey = {
          ...rows.Editing[2]!,
          content: (
            <>
              Numbers<small>{visibleKeys("0123456789")}</small>
            </>
          ),
        };
        if (replacement) {
          const finish = () => {
            setReplacement(undefined);
            setPanel({ kind: "review" });
          };
          return section(
            "replacement",
            "Spell the replacement word",
            [
              letters,
              key(
                "Delete",
                () =>
                  setReplacement({
                    ...replacement,
                    value: replacement.value.slice(0, -1),
                  }),
                !replacement.value,
              ),
              key(
                "Use word",
                () => {
                  const original = text.slice(
                    replacement.start,
                    replacement.end,
                  );
                  const word = /^[A-Z]/.test(original)
                    ? replacement.value[0]!.toUpperCase() +
                      replacement.value.slice(1)
                    : replacement.value;
                  session.compose(
                    text.slice(0, replacement.start) +
                      word +
                      text.slice(replacement.end),
                  );
                  finish();
                },
                !replacement.value,
              ),
              key("Cancel", finish),
            ],
            true,
            finish,
          );
        }
        {
          const prediction =
            PHRASE_CODE_PATTERN.test(text) && candidates.length === 1
              ? predictions[0]!
              : {
                  ...key("Predictions", () =>
                    setPanel({ kind: "row", row: "Predictions" }),
                  ),
                  content: (
                    <>
                      Predictions<small>{candidates[0]?.label}</small>
                    </>
                  ),
                };
          return section(
            "rows",
            "Write a message",
            [
              {
                ...letters,
                content: (
                  <>
                    Letters<small>{visibleKeys(letterGroups.join(""))}</small>
                  </>
                ),
              },
              numberKey,
              prediction,
              key("Message controls", () => setPanel({ kind: "tools" })),
            ],
            true,
          );
        }
      }
      case "row": {
        const tiles = [...rows[panel.row]];
        if (panel.row === "Editing") tiles[2] = back;
        if (panel.row === "Actions" || panel.row === "Letters") tiles.push(back);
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
              groupKey(chars, () => characters(chars, letters)),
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
          [
            ...digitGroups.map((chars) =>
              groupKey(chars, () => characters(chars)),
            ),
            back,
          ],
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
            ...[...chars].map((char) => key(char, () => appendCharacter(char))),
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
        {replacement
          ? "Replace “" +
            text.slice(replacement.start, replacement.end) +
            "” with " +
            (replacement.value || "…")
          : status ||
            message ||
            (!text
              ? "Spell a word, or enter the first letter of each word. For “Can you call Mum?” enter C Y C M."
              : "")}
      </p>
      {showPanel()}
    </>
  );
}
