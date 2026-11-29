/** What a voice command does: open a route, go back, or stop listening. */
export interface VoiceTarget {
  /** Route to open, `"back"` or `"stop-listening"`. */
  to: string;
  /** Name shown in feedback, for example "Privacy settings". */
  label: string;
}

const settings = (section: string) => `/settings?section=${encodeURIComponent(section).replace(/%20/g, "+")}`;
const home = (panel: string, listen = false) => `/?panel=${panel}${listen ? "&listen=1" : ""}`;

interface Rule {
  /** Each phrase matches when all its words appear, in any order. */
  phrases: string[];
  target: VoiceTarget;
  /** Broad words such as "settings" lose to any specific place. */
  general?: boolean;
}

const RULES: Rule[] = [
  { phrases: ["go back", "back", "previous page", "previous"], target: { to: "back", label: "the previous page" }, general: true },
  { phrases: ["home", "home page", "board", "main screen", "start page", "main menu", "essentials"], target: { to: "/", label: "Home" }, general: true },
  { phrases: ["settings", "setting", "options", "preferences page", "configuration"], target: { to: "/settings", label: "Settings" }, general: true },

  // The conversation lives on Home; "start" also turns the microphone on.
  { phrases: ["conversation", "conversations", "talk", "chat", "replies", "reply", "answer", "questions", "talking page"], target: { to: home("conversation"), label: "Conversation" } },
  { phrases: ["start conversation", "start listening", "begin conversation", "start talking", "listen", "turn on listening", "start the mic", "listen to my family", "listen to family", "talk to my family", "talk to family"], target: { to: home("conversation", true), label: "Conversation, listening" } },
  { phrases: ["stop listening", "stop conversation", "end conversation", "turn off listening", "stop the mic", "mute"], target: { to: "stop-listening", label: "Listening off" } },
  { phrases: ["speech controls", "stop speaking", "repeat", "repeat last", "read message"], target: { to: home("speech"), label: "Speech controls" } },
  { phrases: ["rest", "rest mode", "pause", "take a break", "sleep mode"], target: { to: home("rest"), label: "Rest mode" } },
  { phrases: ["controls", "control panel", "tools"], target: { to: home("tools"), label: "Controls" } },

  { phrases: ["keyboard", "type", "typing", "spell", "spelling", "write", "write a message", "letters"], target: { to: "/keyboard", label: "Keyboard" } },
  { phrases: ["phrases", "phrase", "phrase library", "saved phrases", "library", "pictures"], target: { to: "/phrases", label: "Phrase library" } },
  { phrases: ["privacy", "private", "private mode", "cloud", "smart hybrid", "cloud enhanced", "hybrid", "permission", "permissions"], target: { to: settings("Privacy"), label: "Privacy settings" } },
  { phrases: ["input method", "input", "how i control", "control method", "eye control", "head control", "switch scanning", "eye tracking", "eyes", "head", "pointer"], target: { to: settings("Input method"), label: "Input method" } },
  { phrases: ["dwell", "dwell time", "hold time", "how long to hold"], target: { to: settings("Dwell time"), label: "Dwell time" } },
  { phrases: ["voice", "speaking voice", "audio output", "speaker", "sound", "volume"], target: { to: settings("Audio output"), label: "Voice and audio" } },
  { phrases: ["microphone", "mic setting", "mic test", "test mic"], target: { to: settings("Microphone"), label: "Microphone" } },
  { phrases: ["on device ai", "local ai", "ai model", "gemini nano", "nano", "download model"], target: { to: settings("On-device AI"), label: "On-device AI" } },
  { phrases: ["memory", "remember", "what heard remembers", "what you know"], target: { to: settings("What Heard remembers"), label: "What Heard remembers" } },
  { phrases: ["personalization", "personalisation", "personalize", "get to know me", "reply style", "my preferences", "routines", "preferences"], target: { to: settings("Personalization"), label: "Personalization" } },
  { phrases: ["history", "reply history", "chosen replies", "learning"], target: { to: settings("History"), label: "Reply history" } },
  { phrases: ["free tools", "access tools", "head pointer", "accessibility tools"], target: { to: settings("Free access tools"), label: "Free access tools" } },
  { phrases: ["arduino switch", "usb switch", "switch box", "connect switch"], target: { to: settings("Arduino switch"), label: "Arduino switch" } },
  { phrases: ["add caregiver", "pair", "pair phone", "invite family", "add family", "invite"], target: { to: settings("Add caregiver"), label: "Add caregiver" } },
  { phrases: ["caregiver", "carer", "family page", "caregiver page"], target: { to: "/caregiver", label: "Caregiver page" } },
  { phrases: ["dashboard", "ai dashboard", "evaluation"], target: { to: "/ai", label: "AI Dashboard" } },
  { phrases: ["gaze lab", "test my eyes", "eye test", "calibrate eyes", "gaze"], target: { to: "/gaze-lab", label: "Gaze Lab" } },
  { phrases: ["hardware lab", "arduino", "hardware", "emulator"], target: { to: "/hardware-lab", label: "Hardware Lab" } },
  { phrases: ["setup", "set up", "get started", "first time setup"], target: { to: "/setup", label: "Setup" } },
];

/** Words that never decide a command: "can you please take me to the…". */
const FILLER = new Set(
  "a an the to me my i we you can could would please take go open show bring let want wanna like need page screen get into on for of".split(" "),
);
/** Common mishearings by speech recognisers. */
const CORRECTIONS: Record<string, string> = {
  setting: "settings",
  sitting: "settings",
  settling: "settings",
  privacies: "privacy",
  convo: "conversation",
  conversations: "conversation",
  keypad: "keyboard",
  "key board": "keyboard",
  caretaker: "caregiver",
  carer: "caregiver",
};

/** Lower case, strip punctuation, fix mishearings, and reduce plurals and -ing. */
function words(text: string): string[] {
  let clean = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim()} `;
  for (const [heard, meant] of Object.entries(CORRECTIONS)) clean = clean.replaceAll(` ${heard} `, ` ${meant} `);
  return clean.trim().split(" ").filter(Boolean).map(stem);
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** The action a spoken command asks for, or `null` if nothing matches. */
export function matchVoiceCommand(spoken: string): VoiceTarget | null {
  const said = new Set(words(spoken));
  if (!said.size) return null;
  let best: { score: number; target: VoiceTarget } | null = null;
  for (const rule of RULES)
    for (const phrase of rule.phrases) {
      const needed = words(phrase).filter((word) => !FILLER.has(word));
      if (!needed.length || !needed.every((word) => said.has(word))) continue;
      // More matching words wins; a specific place beats a general word.
      const score = needed.length * 100 + (rule.general ? 0 : 50) + phrase.length;
      if (!best || score > best.score) best = { score, target: rule.target };
    }
  return best?.target ?? null;
}

/** Example commands shown while listening. */
export const VOICE_EXAMPLES = ["Start conversation", "Open settings", "Change privacy", "Go home"];
