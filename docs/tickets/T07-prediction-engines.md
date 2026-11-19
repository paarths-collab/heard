# T07 — Local prediction engines

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T01 | Build | `t07-prediction-engines` |

## Goal

Fast, offline, deterministic prediction: initials matching, phrase ranking, next-word suggestions and output validation. Pure functions with thorough tests.

## Read first

- `docs/SPEC.md` §5 (Shortened-sentence expansion, Next-word suggestions), §8 (Generation procedure, Memory)

## Scope

`src/communication/predict/**`. No React, no browser APIs, no Firebase.

## Requirements

1. `normalize(text)`: lowercase, trim, collapse spaces, strip trailing punctuation.
2. `initialsOf(sentence)`: first letter of each word; contractions count as one word ("I'm" gives `i`); digits kept; punctuation ignored.
3. `matchesInitials(sentence, abbr, { allowTypo })`: exact match; with `allowTypo` and `abbr.length >= 5`, allow edit distance 1 (Damerau–Levenshtein).
4. `PhraseIndex`:
   - Built from phrases plus selected responses (text, count, lastUsedAt).
   - `byInitials(abbr)`: exact initials matches, then prefix matches.
   - `byText(prefix)`: phrases containing the typed words.
   - Score = frequency + recency decay (half-life 7 days) + keyword overlap with optional context. Weights in one config object.
5. `relevantForPrompt(question, items, n)`: keyword overlap with a small English stopword list. Used to pick at most 5 phrases and 3 history items (spec §8).
6. `NgramModel`:
   - Word bigram and trigram counts with simple backoff.
   - `train(texts)`, `learn(text)` (incremental), `suggestNext(prefixText, n)`, `complete(partialWord, prefixText, n)`.
   - `serialize()` and `deserialize()` for storage in T04's `ngramModel` store.
   - Seed vocabulary from approved phrases.
7. `validateSuggestions(texts, opts)`: drop empty, over-length (default 80 characters or 14 words), duplicates after normalisation; strip wrapping quotes and numbering.
8. `mergeSuggestions(lists, max = 4)`: priority saved-phrase exact match, then valid AI output, then n-gram guesses; dedupe; keep origin labels.
9. `selectionsToSpell(text)`: number of selections needed to type `text` letter by letter on the four-group keyboard in four-target layout (A2), including spaces. Used by evaluation (T18).

## Acceptance criteria

- [ ] Unit tests cover every function, including contractions, typos, empty input, ties in ranking, serialisation round trip.
- [ ] `iwgtb` matches "I want to go to bed."; "I want to go to the bed." does not match.
- [ ] Coverage of this folder at least 90%.

## Out of scope

Calling AI. UI.
