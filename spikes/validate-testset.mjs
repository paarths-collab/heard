// Validates docs/eval/testset.json against the A13 shape.
// Usage: node spikes/validate-testset.mjs [path]
import { readFileSync } from "node:fs";
import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

const TestSet = z.object({
  version: z.literal(1),
  language: nonEmpty,
  description: nonEmpty,
  questions: z
    .array(
      z.object({
        id: z.string().regex(/^q\d{2}$/),
        question: nonEmpty,
        context: z.array(nonEmpty).max(3),
        acceptableReplies: z.array(nonEmpty).min(1),
      }),
    )
    .length(20),
  abbreviations: z
    .array(
      z.object({
        id: z.string().regex(/^a\d{2}$/),
        abbreviation: z.string().regex(/^[a-z]+$/),
        target: nonEmpty,
      }),
    )
    .length(15),
});

/** First letter of every word, lower case. Matches SPEC §5 example iwgtb. */
export function initials(sentence) {
  return sentence
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z]/g, "").charAt(0))
    .join("");
}

const path = process.argv[2] ?? "docs/eval/testset.json";
const data = TestSet.parse(JSON.parse(readFileSync(path, "utf8")));

const errors = [];
const ids = [...data.questions, ...data.abbreviations].map((item) => item.id);
if (new Set(ids).size !== ids.length) errors.push("Duplicate ids");
for (const item of data.abbreviations) {
  if (initials(item.target) !== item.abbreviation) {
    errors.push(`${item.id}: "${item.target}" has initials ${initials(item.target)}, not ${item.abbreviation}`);
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`OK: ${data.questions.length} questions, ${data.abbreviations.length} abbreviations`);
