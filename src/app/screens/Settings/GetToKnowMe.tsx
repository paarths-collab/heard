import { useState } from "react";
import type { CommunicationProfile } from "../../../contracts/storage";
import {
  MAX_PERSONAL_NOTES,
  styleLabels,
} from "../../../communication/predict/personalization";
import { Panel } from "./Panel";

type Note = CommunicationProfile["notes"][number];
type Starter = Omit<Note, "id">;

/** Example replies show what each style changes before the person picks one. */
const styleExamples: Record<CommunicationProfile["style"], string> = {
  default: "“Yes, tea would be nice.”",
  brief: "“Tea, please.”",
  warm: "“Oh yes, I’d love a cup of tea, thank you.”",
};

/**
 * Starter notes written in the person's own voice. Each one is remembered only
 * when the person selects it, which is their confirmation.
 */
export const starterTopics: { title: string; options: Starter[] }[] = [
  {
    title: "What do you like to drink?",
    options: [
      { kind: "preference", text: "I like tea without sugar.", cues: "tea, drink, sugar, thirsty" },
      { kind: "preference", text: "I prefer coffee with milk.", cues: "coffee, drink, milk, thirsty" },
      { kind: "preference", text: "Water is my usual drink.", cues: "water, drink, thirsty" },
    ],
  },
  {
    title: "What keeps you comfortable?",
    options: [
      { kind: "preference", text: "I feel cold easily. A blanket helps.", cues: "cold, warm, blanket, temperature" },
      { kind: "preference", text: "I like the room quiet and dim.", cues: "noise, light, quiet, room" },
      { kind: "preference", text: "Please help me change position often.", cues: "pillow, position, comfortable, move" },
    ],
  },
  {
    title: "What do you enjoy in the evening?",
    options: [
      { kind: "routine", text: "I enjoy quiet music in the evening.", cues: "music, evening, relax" },
      { kind: "routine", text: "I like watching the news.", cues: "news, tv, television, watch" },
      { kind: "routine", text: "I like to go to bed early.", cues: "bed, sleep, night, tired" },
    ],
  },
  {
    title: "What do you enjoy with visitors?",
    options: [
      { kind: "preference", text: "I love hearing about my grandchildren.", cues: "family, grandchildren, kids, visit" },
      { kind: "preference", text: "I like short visits. I tire easily.", cues: "visit, visitors, tired, rest" },
      { kind: "preference", text: "I enjoy being read to.", cues: "read, book, story, newspaper" },
    ],
  },
];

/**
 * Optional guided setup: style first, then one tap per topic. Every step has
 * Skip, nothing is assumed, and the person reviews the result at the end.
 */
export function GetToKnowMe({
  profile,
  save,
  busy,
  notice,
  onClose,
}: {
  profile: CommunicationProfile;
  save: (
    edit: (current: CommunicationProfile) => CommunicationProfile,
    done?: () => void,
  ) => unknown;
  busy?: boolean;
  notice?: string;
  onClose(): void;
}) {
  // 0 is the style step, 1..n are topics, n + 1 is the summary.
  const [step, setStep] = useState(0);
  const [added, setAdded] = useState<string[]>([]);
  const next = () => setStep((value) => value + 1);
  const common = { busy, notice, hideNavigation: true };

  if (step === 0)
    return (
      <Panel
        title="Get to know me: reply style"
        {...common}
        actions={[
          ...(Object.keys(styleLabels) as CommunicationProfile["style"][]).map(
            (style) => ({
              label: styleLabels[style],
              run: () => save((current) => ({ ...current, style }), next),
            }),
          ),
          { label: "Skip style", run: next },
        ]}
      >
        <p>
          How should suggested replies sound? You can change this any time.
        </p>
        <ul>
          {(Object.keys(styleLabels) as CommunicationProfile["style"][]).map(
            (style) => (
              <li key={style}>
                <strong>{styleLabels[style]}</strong>: {styleExamples[style]}
              </li>
            ),
          )}
        </ul>
      </Panel>
    );

  const topic = starterTopics[step - 1];
  const full = profile.notes.length >= MAX_PERSONAL_NOTES;
  if (topic && !full) {
    const known = new Set(profile.notes.map((note) => note.text));
    const choices = topic.options.filter((option) => !known.has(option.text));
    return (
      <Panel
        title={`Get to know me: ${topic.title}`}
        {...common}
        actions={[
          ...choices.map((option) => ({
            label: option.text,
            run: () =>
              save(
                (current) => ({
                  ...current,
                  notes: [...current.notes, { ...option, id: crypto.randomUUID() }],
                }),
                () => {
                  setAdded((list) => [...list, option.text]);
                  next();
                },
              ),
          })),
          { label: "Skip this", run: next },
        ]}
      >
        <p>
          Step {step} of {starterTopics.length}. Choose the one that sounds like
          you, or skip. Replies use it only when the question is about this.
        </p>
      </Panel>
    );
  }

  return (
    <Panel
      title="Get to know me: done"
      {...common}
      actions={[{ label: "Finish", run: onClose }]}
    >
      <p>
        Style: <strong>{styleLabels[profile.style]}</strong>
      </p>
      {added.length ? (
        <>
          <p>You chose to remember:</p>
          <ul>
            {added.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>No new notes were added.</p>
      )}
      {full && (
        <p>
          You have {MAX_PERSONAL_NOTES} notes, the most allowed. Forget one in
          Preferences and routines to add another.
        </p>
      )}
      <p>Your notes are saved on this device. You can review them, forget them or change sharing in Settings.</p>
    </Panel>
  );
}
