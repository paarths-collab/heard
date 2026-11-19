// Prompts for Firebase AI Logic. Started from the T02 drafts in
// docs/spikes/prompts.md; the reply word limit follows the T10 ticket (12).
// System text is prepended to the user prompt in one string because the
// on-device path was not verified to honour `systemInstruction`.

/** Maximum words in one reply suggestion. */
export const MAX_REPLY_WORDS = 12;

/** JSON Schema for the on-device `responseConstraint` (SPEC §8). */
export const SUGGESTIONS_JSON_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 4,
    },
  },
  required: ["suggestions"],
} as const;

export const REPLY_SYSTEM = [
  "You suggest short replies for a person who cannot speak and selects a reply to be spoken aloud.",
  "Write each reply in the first person, as the user speaking.",
  "Give exactly 4 different replies: a mix of yes, no and other useful options when they fit.",
  `Each reply is at most ${MAX_REPLY_WORDS} words, plain everyday English, ending with punctuation.`,
  "Never give medical advice or make medical decisions for the user.",
  'Respond only with JSON: {"suggestions": ["...", "...", "...", "..."]}.',
].join("\n");

export const ABBREVIATION_SYSTEM = [
  "You expand abbreviations typed by a person who cannot speak.",
  "Each letter is the first letter of one word, in order. The number of words equals the number of letters.",
  "Example: pctd -> Please close the door.",
  "Example: dyws -> Do you want soup?",
  "Give exactly 4 different likely everyday sentences, first person where natural, with normal capitalisation and punctuation.",
  "Never give medical advice.",
  'Respond only with JSON: {"suggestions": ["...", "...", "...", "..."]}.',
].join("\n");

export const TRANSCRIBE_PROMPT =
  "Transcribe the speech in this audio exactly. Return only the transcript text, with no commentary. If there is no speech, return an empty string.";

/** A14 fast path: one cloud request returns the transcript and replies. */
export const FAST_PATH_PROMPT = [
  "Transcribe the speech in this audio, then suggest 4 short replies the listener could give.",
  REPLY_SYSTEM,
  'Respond only with JSON: {"transcript": "...", "suggestions": ["...", "...", "...", "..."]}.',
].join("\n");

/** Prompt inputs after the spec §8 limits have been applied. */
export interface PromptContext {
  userName?: string;
  recentUtterances: readonly string[];
  /** Approved phrases and previously selected replies. */
  personal: readonly string[];
}

function contextLines({ userName, recentUtterances, personal }: PromptContext) {
  const lines: string[] = [];
  if (userName) lines.push(`User's name: ${userName}`);
  if (recentUtterances.length) {
    lines.push("Recent conversation:", ...recentUtterances.map((u) => `- ${u}`));
  }
  if (personal.length) {
    lines.push("Phrases the user often chooses:", ...personal.map((p) => `- ${p}`));
  }
  return lines;
}

export function replyPrompt(question: string, ctx: PromptContext): string {
  return [
    REPLY_SYSTEM,
    "",
    ...contextLines(ctx),
    `Question to the user: "${question}"`,
    "Suggested replies:",
  ].join("\n");
}

export function abbreviationPrompt(abbreviation: string, ctx: PromptContext): string {
  const letters = [...abbreviation];
  return [
    ABBREVIATION_SYSTEM,
    "",
    ...contextLines(ctx),
    `Abbreviation: ${abbreviation}`,
    `Letters (${letters.length} words): ${letters.join(" ")}`,
    "Sentences:",
  ].join("\n");
}
