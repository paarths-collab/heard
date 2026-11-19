// Draft prompts for T02. Mirrored in docs/spikes/prompts.md; keep both in sync.

/** JSON Schema for every text response (SPEC §8 "Required model output"). */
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
  "Each reply is at most 8 words, plain everyday English, ending with punctuation.",
  'Respond only with JSON: {"suggestions": ["...", "...", "...", "..."]}.',
].join("\n");

export function replyPrompt(question: string, context: string[], userName: string): string {
  const lines = [`User's name: ${userName}`];
  if (context.length > 0) lines.push(`Recent conversation:\n${context.map((c) => `- ${c}`).join("\n")}`);
  lines.push(`Question to the user: "${question}"`);
  lines.push("Suggested replies:");
  return lines.join("\n");
}

export const ABBREVIATION_SYSTEM = [
  "You expand abbreviations typed by a person who cannot speak.",
  "Each letter is the first letter of one word, in order. The number of words equals the number of letters.",
  "Example: pctd -> Please close the door.",
  "Example: dyws -> Do you want soup?",
  "Give exactly 4 different likely everyday sentences, first person where natural, with normal capitalisation and punctuation.",
  'Respond only with JSON: {"suggestions": ["...", "...", "...", "..."]}.',
].join("\n");

export function abbreviationPrompt(abbreviation: string): string {
  const letters = abbreviation.split("").join(" ");
  return `Abbreviation: ${abbreviation}\nLetters (${abbreviation.length} words): ${letters}\nSentences:`;
}

export const TRANSCRIBE_PROMPT =
  "Transcribe the speech in this audio exactly. Return only the transcript text, with no commentary. If there is no speech, return an empty string.";

/** Fallback when structured output fails: parse "1. ..." lines. */
export const NUMBERED_LIST_SUFFIX =
  "\nIf you cannot output JSON, output a numbered list instead, one suggestion per line: 1. ... 2. ... 3. ... 4. ...";
