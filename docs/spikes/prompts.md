# T02 draft prompts and response schema

Source of truth for the spike run: `spikes/prompts.ts`. Keep this file in sync with it. T07, T10 and T15 should start from these drafts and update them once measured results exist (see `RESULTS.md`).

The same prompt text is sent to the on-device model and to the cloud model so the two can be compared fairly. The system text is prepended to the user prompt in one string, because the on-device path (Chrome's built-in Gemini Nano through Firebase AI Logic) was not verified to honour `systemInstruction`.

## Response schema

Every text task returns the shape from SPEC §8:

```json
{ "suggestions": ["Yes, please.", "No, thank you.", "Maybe later."] }
```

JSON Schema (on-device: `onDeviceParams.promptOptions.responseConstraint`):

```json
{
  "type": "object",
  "properties": {
    "suggestions": {
      "type": "array",
      "items": { "type": "string" },
      "minItems": 1,
      "maxItems": 4
    }
  },
  "required": ["suggestions"]
}
```

Cloud (`inCloudParams.generationConfig`):

```ts
{
  responseMimeType: "application/json",
  responseSchema: Schema.object({
    properties: { suggestions: Schema.array({ items: Schema.string() }) },
  }),
  temperature: 0.4,
}
```

The application, not the model, attaches `inferenceSource` and timing.

### Parsing and validation

1. Strip a surrounding Markdown code fence if present (record that it happened).
2. `JSON.parse`; accept only an object with a `suggestions` array; keep non-empty strings.
3. If parsing fails, fall back to a numbered list: lines matching `1. text`, `1) text`, `- text`.
4. Validate each candidate (length, no duplicates after normalisation; for abbreviations, initials must match the input) and keep at most 4.

Fallback suffix, appended only if structured output turns out not to work on-device:

```text
If you cannot output JSON, output a numbered list instead, one suggestion per line: 1. ... 2. ... 3. ... 4. ...
```

## Reply suggestions

System text:

```text
You suggest short replies for a person who cannot speak and selects a reply to be spoken aloud.
Write each reply in the first person, as the user speaking.
Give exactly 4 different replies: a mix of yes, no and other useful options when they fit.
Each reply is at most 8 words, plain everyday English, ending with punctuation.
Respond only with JSON: {"suggestions": ["...", "...", "...", "..."]}.
```

User prompt template (context holds at most 3 recent utterances, SPEC §8):

```text
User's name: {userName}
Recent conversation:
- {utterance 1}
- {utterance 2}
Question to the user: "{question}"
Suggested replies:
```

The "Recent conversation" block is omitted when there is no context. In production (T07/T10) up to 5 approved phrases and 3 previously selected replies are added as a "Phrases the user often chooses" block.

## Abbreviation expansion

Rule used throughout the project: one letter per word, the first letter of each word, in order (validated by `spikes/validate-testset.mjs`).

System text:

```text
You expand abbreviations typed by a person who cannot speak.
Each letter is the first letter of one word, in order. The number of words equals the number of letters.
Example: pctd -> Please close the door.
Example: dyws -> Do you want soup?
Give exactly 4 different likely everyday sentences, first person where natural, with normal capitalisation and punctuation.
Respond only with JSON: {"suggestions": ["...", "...", "...", "..."]}.
```

The few-shot examples are deliberately not items in `docs/eval/testset.json`, so they do not inflate the hit rate. Keep it that way when tuning.

User prompt template:

```text
Abbreviation: {abbreviation}
Letters ({n} words): {letters separated by spaces}
Sentences:
```

## Audio transcription (cloud only, A5)

Sent to a separate `getGenerativeModel` instance with `mode: ONLY_IN_CLOUD` and model `VITE_CLOUD_MODEL` (default `gemini-4-hydrogen`), with the clip as `inlineData` of type `audio/webm`:

```text
Transcribe the speech in this audio exactly. Return only the transcript text, with no commentary. If there is no speech, return an empty string.
```

A14 fast-path variant (only when both cloud audio consent and cloud text permission are on), not yet measured:

```text
Transcribe the speech in this audio, then suggest 4 short first-person replies the listener could give.
Respond only with JSON: {"transcript": "...", "suggestions": ["...", "...", "...", "..."]}.
```
