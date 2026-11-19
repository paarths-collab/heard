import { useLayoutEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TileSection, type Choice } from "../../components/TileSection";
import { StatePanel } from "../../components/StatePanel";
import { phraseChoices } from "../../components/phraseChoices";
import { usePhrases } from "../../components/usePhrases";
import { AppLayout } from "../../layout/AppLayout";
import {
  usePhrasePlayback,
  usePlaybackDisplay,
} from "../../layout/phrasePlayback";
import { useInputMethod } from "../../layout/useInputMethod";
import { RepliesSlot } from "./replies/RepliesSlot";
import { useListening } from "../../../listening";
import { useServices } from "../../services/ServicesProvider";

const sections = [
  { id: "replies", label: "Replies" },
  { id: "essentials", label: "Essentials" },
  { id: "actions", label: "Actions" },
  { id: "speech", label: "Speech controls" },
];

export default function Home() {
  const method = useInputMethod();
  const compact = method === "gaze";
  const navigate = useNavigate();
  const { phrases, error, retry } = usePhrases();
  const playback = usePhrasePlayback();
  const { lastCompleted } = usePlaybackDisplay();
  const { session: listening } = useListening(useServices());
  useLayoutEffect(
    () => () => {
      if (listening.active) listening.stop();
    },
    [listening],
  );
  const [panel, setPanel] = useState("sections");
  const visible = (id: string) => method && (!compact || panel === id);
  const sectionProps = {
    method,
    back: compact
      ? {
          id: "back",
          label: "Sections",
          onActivate: () => setPanel("sections"),
        }
      : undefined,
  };
  const pinned = phrases.filter((phrase) => phrase.pinned).slice(0, 4);
  const actions: Choice[] = [
    {
      id: "keyboard",
      label: "Keyboard",
      onActivate: () => navigate("/keyboard"),
    },
    {
      id: "library",
      label: "Phrase Library",
      onActivate: () => navigate("/phrases"),
    },
    {
      id: "listening",
      label: listening.active ? "Stop listening" : "Start listening",
      detail: listening.active ? "Microphone on" : "Microphone off",
      onActivate: () => void listening.toggle(),
    },
    {
      id: "settings",
      label: "Settings",
      onActivate: () => navigate("/settings"),
    },
  ];
  return (
    <AppLayout method={method} title="Home">
      {compact && panel === "sections" && (
        <TileSection
          id="home-sections"
          label="Choose a section"
          method={method}
          choices={sections.map((section) => ({
            ...section,
            onActivate: () => setPanel(section.id),
          }))}
        />
      )}
      {visible("replies") && <RepliesSlot {...sectionProps} />}
      {visible("essentials") && (
        <TileSection
          id="essentials"
          label="Essentials"
          choices={phraseChoices(pinned, playback.select)}
          {...sectionProps}
        >
          {error &&
            (pinned.length === 0 ? (
              <StatePanel
                state="error"
                message="Could not load saved phrases."
                sectionId="essentials"
                onRetry={retry}
              />
            ) : (
              <p role="status">Phrase updates are unavailable.</p>
            ))}
          {!error && !pinned.length && (
            <StatePanel state="ready" message="No pinned phrases" />
          )}
        </TileSection>
      )}
      {visible("actions") && (
        <TileSection
          id="actions"
          label="Actions"
          choices={actions}
          {...sectionProps}
        />
      )}
      {visible("speech") && (
        <TileSection
          id="speech"
          label="Speech controls"
          {...sectionProps}
          choices={[
            { id: "stop", label: "Stop", onActivate: playback.stop },
            {
              id: "repeat",
              label: "Repeat last",
              disabled: !lastCompleted,
              onActivate: playback.repeat,
            },
            {
              id: "record-next",
              label: "Record next question",
              onActivate: () => void listening.recordNext(),
            },
          ]}
        />
      )}
    </AppLayout>
  );
}
