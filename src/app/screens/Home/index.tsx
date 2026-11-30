import { useEffect, useState, useSyncExternalStore } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { TileSection, type Choice } from "../../components/TileSection";
import { PagedText } from "../../components/PagedText";
import { StatePanel } from "../../components/StatePanel";
import { usePhrases } from "../../components/usePhrases";
import { useWideFrame } from "../../layout/useWideFrame";
import { AppLayout } from "../../layout/AppLayout";
import {
  usePhrasePlayback,
  usePlaybackDisplay,
} from "../../layout/phrasePlayback";
import { useInputMethod } from "../../layout/useInputMethod";
import { useSelection } from "../../../accessibility/components/useSelection";
import { RepliesSlot } from "./replies/RepliesSlot";
import { useListening } from "../../../listening";
import { MicrophoneSetup } from "../../../listening/MicrophoneSetup";
import { useServices } from "../../services/ServicesProvider";
import {
  letterGroups,
  visibleKeys,
} from "../../../communication/keyboard/groups";
import { HelperControls } from "../Settings/Panel";
import { usePhrasePictures } from "../../components/usePhrasePictures";
import { useHelpAlert } from "../../layout/useHelpAlert";
import { isHelpPhrase, type Utterance } from "../../../contracts";
import styles from "../../layout/communication.module.css";

type Panel =
  | "essentials"
  | "sections"
  | "tools"
  | "speech"
  | "conversation"
  | "recording"
  | "replies"
  | "reading"
  | "rest"
  | "wake"
  | "help"
  | "welcome"
  | "about";

/** Remembers, in this browser only, that the welcome choices were shown. */
export const WELCOME_KEY = "heard:welcomed:v1";
function firstVisit() {
  try {
    return window.localStorage.getItem(WELCOME_KEY) === null;
  } catch {
    return false;
  }
}
function markWelcomed() {
  try {
    window.localStorage.setItem(WELCOME_KEY, "1");
  } catch {
    /* Storage blocked: the welcome may show again next time. */
  }
}
/** Home sections that can be opened directly: `/?panel=conversation`. */
export const LINKABLE_PANELS = [
  "essentials",
  "sections",
  "tools",
  "speech",
  "conversation",
  "recording",
  "replies",
  "rest",
  "welcome",
  "about",
  "microphone-setup",
] as const;
type LinkablePanel = (typeof LINKABLE_PANELS)[number];
const isLinkable = (value: string | null): value is LinkablePanel =>
  !!value && (LINKABLE_PANELS as readonly string[]).includes(value);

/** The demo question: replies appear at once, from memory, quick answers and AI. */
export const DEMO_QUESTION = "Would you like some tea?";
// Mark the example by identity so a live question with the same wording stays live.
const demoQuestions = new WeakSet<Utterance>();

/** Spoken follow-ups after "I need help", kept out of alerts and learned history. */
export const helpDetails = [
  "I'm in pain.",
  "I can't breathe well.",
  "I need the bathroom.",
];

/** How long "Ready to choose again?" waits before returning to rest. */
export const WAKE_CHECK_MS = 10_000;

export default function Home() {
  const method = useInputMethod();
  const wide = useWideFrame();
  const navigate = useNavigate();
  const services = useServices();
  const { phrases, error, retry } = usePhrases();
  const { appearance } = usePhrasePictures();
  const playback = usePhrasePlayback();
  const { lastCompleted, text: message } = usePlaybackDisplay();
  const { session: listening, state: listeningState } = useListening(services);
  const { state: selectionState } = useSelection();
  const conversation = useSyncExternalStore(
    (notify) => services.conversation.subscribe(notify),
    () => services.conversation.getState(),
  );
  const question = conversation.lastQuestion;
  const [seen, setSeen] = useState(question);
  const [panel, setPanel] = useState<Panel>(
    question ? "replies" : firstVisit() ? "welcome" : "essentials",
  );
  const showingDemo = panel === "replies" && !!question && demoQuestions.has(question);
  const finishWelcome = (next: Panel) => {
    markWelcomed();
    setPanel(next);
  };
  // Direct links (nav bar, voice commands) only open a section: `?panel=conversation`.
  // They never start the microphone; capture starts only from a confirmed control
  // or a fresh, explicit voice command.
  const [params, setParams] = useSearchParams();
  const linked = params.get("panel");
  const [microphoneSetup, setMicrophoneSetup] = useState(false);
  const [openedLink, setOpenedLink] = useState<string | null>(null);
  if (isLinkable(linked) && openedLink !== linked) {
    setOpenedLink(linked);
    setMicrophoneSetup(linked === "microphone-setup");
    setPanel(linked === "microphone-setup" ? "conversation" : linked);
  } else if (!linked && openedLink) setOpenedLink(null);
  useEffect(() => {
    if (!linked) return;
    if (isLinkable(linked)) markWelcomed();
    if (linked === "microphone-setup") {
      listening.stop();
      playback.stop();
    }
    setParams({}, { replace: true });
  }, [linked, listening, playback, setParams]);
  const resting = panel === "rest" || panel === "wake";
  // A new question opens its choices only after an in-progress selection ends,
  // and never interrupts rest: the person chooses when to wake.
  if (question && question !== seen && !selectionState.dwellTargetId) {
    setSeen(question);
    if (!resting) setPanel("replies");
  }
  // An unanswered wake check returns to rest, so a stray glance cannot wake the board.
  useEffect(() => {
    if (panel !== "wake") return;
    const timer = setTimeout(() => setPanel("rest"), WAKE_CHECK_MS);
    return () => clearTimeout(timer);
  }, [panel]);
  const back = (next: Panel, label = "Back"): Choice => ({
    id: "back",
    label,
    onActivate: () => setPanel(next),
  });
  const home = back("essentials", "Home");
  // While a help alert is open, offer "I'm OK now" in place of the last non-help
  // essential. The swap waits for any selection in progress, so no tile moves under it.
  const helpAlert = useHelpAlert();
  const [helpShown, setHelpShown] = useState(false);
  if (!!helpAlert !== helpShown && !selectionState.dwellTargetId)
    setHelpShown(!!helpAlert);
  const cards: Choice[] = phrases
    .filter((phrase) => phrase.pinned)
    .slice(0, 4)
    .map((phrase) => ({
      id: phrase.id,
      label: phrase.text,
      ...appearance(phrase),
      onActivate: () => {
        playback.select(phrase.text);
        // After asking for help from Home, offer what kind of help, one selection away.
        if (isHelpPhrase(phrase.text) && panel === "essentials") setPanel("help");
      },
    }));
  const write = () => {
    if (listeningState.latestQuestion) listening.pauseForWriting();
    else if (listening.active) listening.stop();
    navigate(
      listeningState.latestQuestion ? "/keyboard?reply=words" : "/keyboard",
    );
  };
  const keyboard: Choice = {
    id: "keyboard",
    label: listeningState.latestQuestion ? "Build a reply" : "Keyboard",
    detail:
      visibleKeys(letterGroups.join("")) + " · " + visibleKeys("0123456789"),
    onActivate: write,
  };
  const microphoneActive = listening.active && listeningState.status !== "writing";
  const microphone: Choice = {
    id: "listening",
    label: microphoneActive ? "Stop listening" : "Start conversation",
    detail: microphoneActive
      ? "Turn microphone off"
      : "Use the microphone for a live question",
    onActivate: () => void listening.toggle(),
  };
  const demoChoice: Choice = {
    id: "demo",
    label: "Try a demo conversation",
    detail: microphoneActive
      ? "Stop listening to try the demo"
      : "Sample question · microphone off",
    disabled: microphoneActive,
    onActivate: () => {
      if (listening.active && listening.getState().status !== "writing") return;
      if (listening.active) listening.stop();
      else services.conversation.clear();
      services.conversation.addUtterance(DEMO_QUESTION, true);
      const example = services.conversation.getState().lastQuestion;
      if (example) demoQuestions.add(example);
      finishWelcome("replies");
    },
  };
  const record: Choice = {
    id: "record-next",
    label: listeningState.message ? "Retry question" : "Record next question",
    disabled: ["opening", "calibrating", "recording", "transcribing"].includes(
      listeningState.status,
    ),
    onActivate: () => void listening.recordNext(),
  };
  const setup: Choice = {
    id: "setup",
    label: "Microphone setup",
    onActivate: () => {
      listening.stop();
      playback.stop();
      setMicrophoneSetup(true);
    },
  };
  const conversationChoice: Choice = {
    id: "conversation",
    label: "Conversation",
    detail: "Listen · AI replies",
    onActivate: () => setPanel("conversation"),
  };
  const tools: Choice = {
    id: "tools",
    label: "Controls",
    detail: "Phrases · Speech · Settings",
    onActivate: () => setPanel("tools"),
  };
  const more: Choice = {
    id: "more",
    label: "More",
    detail: "Keyboard · Conversation · Demo",
    onActivate: () => setPanel("sections"),
  };
  const cancelHelp: Choice = {
    id: "cancel-help",
    label: "I'm OK now",
    detail: "Cancel help alert",
    onActivate: () => {
      playback.cancelHelp();
    },
  };
  function withCancelHelp(choices: Choice[]): Choice[] {
    const index = choices.findLastIndex((choice) => !isHelpPhrase(choice.label));
    if (!helpShown || index < 0) return choices;
    return choices.map((choice, at) => (at === index ? cancelHelp : choice));
  }
  function section(id: string, label: string, choices: Choice[]) {
    return (
      <TileSection
        key={id}
        id={id}
        label={label}
        method={method}
        choices={choices}
      />
    );
  }
  let content;
  switch (panel) {
    case "essentials":
      content = (
        <TileSection
          key="essentials"
          id="essentials"
          label="Essentials"
          method={method}
          choices={[...withCancelHelp(cards.slice(0, 3)), more]}
        >
          {error && (
            <StatePanel
              state="error"
              message="Phrase updates are unavailable."
              sectionId="essentials"
              onRetry={retry}
            />
          )}
        </TileSection>
      );
      break;
    case "sections":
      content = (
        <TileSection
          key="sections"
          id="home-sections"
          label="Choose a section"
          method={method}
          back={home}
          choices={[...cards.slice(3), keyboard, conversationChoice, tools, demoChoice]}
        />
      );
      break;
    case "tools":
      content = (
        <TileSection
          key="tools"
          id="actions"
          label="Controls"
          method={method}
          back={home}
          choices={[
            {
              id: "rest",
              label: "Rest",
              detail: "Pause choices until you wake the board",
              onActivate: () => setPanel("rest"),
            },
            {
              id: "speech",
              label: "Speech controls",
              onActivate: () => setPanel("speech"),
            },
            {
              id: "library",
              label: "Phrase Library",
              onActivate: () => navigate("/phrases"),
            },
            {
              id: "settings",
              label: "Settings",
              onActivate: () => navigate("/settings"),
            },
            conversationChoice,
          ]}
        />
      );
      break;
    case "speech":
      content = (
        <TileSection
          id="speech"
          label="Speech controls"
          method={method}
          back={home}
          choices={[
            { id: "stop", label: "Stop", onActivate: playback.stop },
            {
              id: "repeat",
              label: "Repeat last",
              disabled: !lastCompleted,
              onActivate: playback.repeat,
            },
            microphone,
            {
              id: "read-message",
              label: "Read message",
              disabled: !message,
              onActivate: () => setPanel("reading"),
            },
          ]}
        />
      );
      break;
    case "welcome":
      content = (
        <TileSection
          key="welcome"
          id="welcome"
          label="Welcome to Heard"
          method={method}
          choices={[
            {
              id: "start",
              label: "Start talking now",
              detail: "Open your communication board",
              onActivate: () => finishWelcome("essentials"),
            },
            demoChoice,
            {
              id: "setup",
              label: "Set up for a person",
              detail: "Names, voice, controls, privacy",
              onActivate: () => {
                markWelcomed();
                navigate("/setup");
              },
            },
            {
              id: "about",
              label: "How Heard works",
              onActivate: () => setPanel("about"),
            },
          ]}
        >
          <p className={styles.welcome}>
            <strong>Your words, your choice, your voice.</strong><br />
            Heard helps people who can’t speak. A family member asks a question,
            Heard shows reply choices, and the person picks what their device says aloud.
          </p>
        </TileSection>
      );
      break;
    case "about":
      content = (
        <TileSection
          key="about"
          id="about"
          label="How Heard works"
          method={method}
          back={back("welcome")}
          choices={[
            demoChoice,
            { id: "about-start", label: "Start talking now", onActivate: () => finishWelcome("essentials") },
          ]}
        >
          <ol className={styles.welcome}>
            <li>Select Start conversation, then have a family member ask a question.</li>
            <li>Heard shows short reply choices.</li>
            <li>Choose with a pointer, touch, head movement, gaze, or a switch.</li>
          </ol>
          <p className={styles.welcome}>
            Nothing is said until you choose it. The demo uses a sample question with the microphone off.
          </p>
        </TileSection>
      );
      break;
    case "help":
      content = section(
        "help-detail",
        "What do you need?",
        [
          ...helpDetails.map((text) => ({
            id: "help-" + text,
            label: text,
            onActivate: () => playback.sayHelpDetail(text),
          })),
          home,
        ],
      );
      break;
    case "rest":
      content = (
        <TileSection
          key="rest"
          id="rest"
          label="Resting"
          method={method}
          choices={[
            {
              id: "wake",
              label: "Wake up",
              detail: "Choose this to start again",
              onActivate: () => setPanel("wake"),
            },
            ...cards.filter((card) => isHelpPhrase(card.label)).slice(0, 1),
            ...(helpShown ? [cancelHelp] : []),
          ]}
        >
          <p role="status">
            Resting. Only Wake up{cards.some((card) => isHelpPhrase(card.label)) ? " and help" : ""} can be chosen.
          </p>
        </TileSection>
      );
      break;
    case "wake":
      content = section("wake", "Ready to choose again?", [
        {
          id: "wake-yes",
          label: "Yes, I'm ready",
          onActivate: () => setPanel(question ? "replies" : "essentials"),
        },
        { id: "keep-resting", label: "Keep resting", onActivate: () => setPanel("rest") },
      ]);
      break;
    case "reading":
      content = (
        <TileSection
          id="read-message"
          label="Your message"
          method={method}
          choices={[]}
        >
          <PagedText
            text={message}
            sectionId="read-message"
            onClose={() => setPanel("speech")}
            action={{ label: "Stop", run: playback.stop }}
          />
        </TileSection>
      );
      break;
    case "conversation":
      content = section("microphone", "Conversation", [
        microphone,
        {
          id: "replies",
          label: "Replies",
          detail: "AI suggestions · Enter a question",
          onActivate: () => setPanel("replies"),
        },
        {
          id: "recording",
          label: "Microphone controls",
          onActivate: () => setPanel("recording"),
        },
        home,
      ]);
      break;
    case "recording":
      content = section("recording", "Microphone controls", [
        record,
        setup,
        microphone,
        back("conversation"),
      ]);
      break;
    case "replies":
      content = (
        <RepliesSlot
          method={method}
          demo={showingDemo}
          back={back("conversation", "Conversation")}
        />
      );
      break;
  }
  return (
    <HelperControls pointer={method === "pointer"}>
      <AppLayout
        method={method}
        title={microphoneSetup ? "Microphone setup" : showingDemo ? "Demo conversation" : "Home"}
        board
        dashboard={wide && method === "pointer" && panel === "essentials" && !microphoneSetup}
        frame
      >
        {microphoneSetup ? (
          <MicrophoneSetup
            method={method}
            onClose={() => {
              setMicrophoneSetup(false);
              setPanel("conversation");
            }}
          />
        ) : (
          content
        )}
        {wide && method === "pointer" && panel === "essentials" && !microphoneSetup &&
          <TileSection id="quick-actions" label="Communicate" method={method} choices={[
            conversationChoice,demoChoice,keyboard,
            {id:"library",label:"Phrase Library",detail:"Your saved words and pictures",onActivate:()=>navigate("/phrases")},
          ]} />}

      </AppLayout>
    </HelperControls>
  );
}
