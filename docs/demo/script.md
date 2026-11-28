# Demo video script (template)

**Status: draft template. Final review pending.** T23 has not been run on the desktop yet. Every desktop result in [`docs/testing/acceptance.md`](../testing/acceptance.md) is **pending**, so no claim from its [Allowed claims](../testing/acceptance.md#allowed-claims) table is allowed today. Every segment below names the claims it depends on. Do not record a segment until its claims are **Allowed: Yes**. Where a claim stays pending or fails, use the fallback line or cut the segment.

Rules for the video (hackathon): at most 3 minutes, English, uploaded to YouTube, shows the app working. Judging: hybrid implementation, complete product, specific audience, non-obvious idea.

## How to finish this template

1. Complete the T23 desktop run and update the **Allowed** column in `acceptance.md`.
2. Run test N on the AI Dashboard (`/ai`) for both routes and export the results JSON.
3. Replace every `[PLACEHOLDER]` below. Numbers are copied exactly from the export; name the export file in the [evidence log](#evidence-log).
4. Delete every segment or line whose condition is not met. Re-time the script (see [Timing](#timing)).
5. Replace `[STORY_PLACEHOLDER]`. Use the fictional user Sam unless a real participant consents to sharing their story.
6. Mark the final review in [Review](#review).

## Placeholders

| Placeholder | Source | Filled |
| --- | --- | --- |
| Product name | Owner | Yes: Heard |
| `[STORY_PLACEHOLDER]` | Owner; consent required for a real person | No |
| `[HOSTING_URL]` | T22 deploy output, verified by test M | No |
| `[N_REPLY_HIT_DEVICE]`, `[N_REPLY_HIT_CLOUD]` | Test N export, reply hit rate per route (x of 20) | No |
| `[N_ABBR_HIT_DEVICE]`, `[N_ABBR_HIT_CLOUD]` | Test N export, abbreviation hit rate per route (x of 15) | No |
| `[N_MEDIAN_MS_DEVICE]`, `[N_MEDIAN_MS_CLOUD]` | Test N export, median latency | No |
| `[N_P95_MS_DEVICE]`, `[N_P95_MS_CLOUD]` | Test N export, 95th percentile latency | No |
| `[N_SELECTIONS_SAVED]` | Test N export, selections per message against letter-by-letter spelling | No |
| `[K_ACCURACY]` | Test K record (only if gaze is shown) | No |

## Script

Narration is in quotes. Shots refer to [`shotlist.md`](shotlist.md).

### 0:00–0:20 Problem and the person it serves

Shot S1. Requires: none (no product capability claimed; interface only on screen).

> "[STORY_PLACEHOLDER — one or two sentences: who Sam is, why speaking and typing are hard.] Heard is a communication assistant in the browser. Sam answers with head movement or a switch, and nothing is ever said for Sam until Sam chooses it."

Condition: the last sentence restates claims C1 and C5. If either is not allowed, use instead:

> "[STORY_PLACEHOLDER] Heard is a communication assistant built for people like Sam."

### 0:20–0:55 Spoken question to spoken answer, hands-free

Shot S2. Requires: C3 (C, H), C4 (D), C5 (E, L), C1 (A). Badge wording requires C7 or C8 for the badge shown.

> "A visitor asks a question. With Sam's permission, Gemini transcribes it. Heard suggests up to four replies, using Sam's own past choices. The suggestions stay silent. Sam picks one with a head gesture, and only then does the laptop speak."

Fallbacks:

- C3 not allowed: use a verified local transcription path only if it passed the reply flow in D. Use "A question comes in" without naming a transcription model. If that path is unavailable, cut the segment.
- C4 not allowed: cut this segment and extend S3 or S4.
- C1 not allowed: say "Sam picks one" and show pointer dwell (no hands-free claim).

### 0:55–1:25 Caregiver adds a phrase from a phone

Shot S3. Requires: C2 (B); hands-free wording requires C1 (A).

> "Sam's family can add phrases from a phone. Dad adds 'Can you open the window?' with shortcut q7. It appears on Sam's laptop a moment later, and Sam says it hands-free."

Fallback: C2 not allowed, cut the segment.

### Optional 15 s: Help reaches the family

Shot S3b. Requires: C15 (O). Use it in place of S3 if both do not fit.

> "If Sam selects 'I need help', the room hears it, and Dad's phone shows an alert. He taps 'I'm on my way', and Sam's screen tells Sam help is coming. Only the alert is shared, never Sam's words."

Fallback: C15 not allowed, cut the segment.

### 1:25–1:55 Network off

Shot S4a. Requires: C10 (J).

> "Now the internet is off. Saved phrases still load and still speak, with a voice installed on the laptop."

Shot S4b. **Only if** C7 (G) **and** C13 (G plus offline AI steps 3 and 4) are allowed. T02 spike results and test G must both confirm offline AI.

> "And predictions keep working: this one came from Chrome's built-in Gemini Nano, on the device. See the Device AI badge."

Fallbacks:

- C13 not allowed but C7 allowed: cut S4b here; mention on-device inference in S5 instead.
- C10 not allowed: cut the whole segment. Never say the app works offline.

### 1:55–2:25 Network on: cloud and hybrid fallback

Shot S5a. Requires: C8 (H), C9 (I).

> "Back online, in Smart Hybrid mode. On this laptop the reply came from the device. In a browser without the on-device model, the same request falls back to Gemini in the cloud through Firebase AI Logic, only because cloud text is switched on. The badge says Cloud AI."

Shot S5b. Requires: C12 (M).

> "Anyone without the local model, like a judge, can still speak saved phrases and choose to turn on cloud suggestions."

Fallbacks:

- C9 not allowed but C8 allowed: "With permission, predictions can use Gemini in the cloud through Firebase AI Logic." No fallback claim.
- C8 and C9 not allowed: cut S5a. Keep S5b only if C12 is allowed.

### 2:25–3:00 Results and architecture

Shot S6. Requires: C14 (N). Every number from the test N export, unchanged.

> "We measured both routes on the same 35 test items. On the device, an acceptable reply was in the top four [N_REPLY_HIT_DEVICE] of 20 times; in the cloud, [N_REPLY_HIT_CLOUD]. Abbreviations: [N_ABBR_HIT_DEVICE] and [N_ABBR_HIT_CLOUD] of 15. Median latency: [N_MEDIAN_MS_DEVICE] and [N_MEDIAN_MS_CLOUD] milliseconds. Compared with spelling letter by letter, Sam saves [N_SELECTIONS_SAVED] selections per message."

Fallback: C14 not allowed, cut every number. Say nothing about accuracy or speed.

Shot S7. Requires: none for the diagram; each product is in the code (see [Devpost: How we built it](devpost.md#how-we-built-it)).

> "It runs on Firebase: AI Logic for hybrid inference, Firestore for shared phrases, Authentication, App Check and Hosting. Heard: a voice that waits for Sam's choice."

## Timing

Read-aloud estimate at 150 words per minute. Word counts are the full narration with every conditional line kept (the longest version); placeholders count as two words each.

| Segment | Slot | Words | Estimated time |
| --- | --- | --- | --- |
| S1 | 20 s | about 45 (story placeholder counted as 20) | about 18 s |
| S2 | 35 s | 44 | 18 s |
| S3 | 30 s | 32 | 13 s |
| S4a + S4b | 30 s | 39 | 16 s |
| S5a + S5b | 30 s | 69 | 28 s |
| S6 + S7 | 35 s | 79 | 32 s |
| **Total** | 180 s | **about 310** | **about 125 s narration** |

The main narration contains 285 words with each placeholder counted as one word. With the story and results filled in, budget about 125 seconds for narration at 150 words per minute. Time the finished script with the screen actions and record the result in [Review](#review).

## Evidence log

Fill one row per claim used in the final cut.

| Claim | Segment | Acceptance test(s) and result | Evidence file (export, recording) |
| --- | --- | --- | --- |
| C1 | S1, S2, S3 | A: pending | |
| C2 | S3 | B: pending | |
| C3 | S2 | C, H: pending | |
| C4 | S2 | D: pending | |
| C5 | S1, S2 | E, L: pending | |
| C7 | S4b, S5a | G: pending | |
| C8 | S5a | H: pending | |
| C9 | S5a | I: pending | |
| C10 | S4a | J: pending | |
| C12 | S5b | M: pending | |
| C13 | S4b | G plus offline AI steps 3 and 4: pending | |
| C14 | S6 | N: pending; no export yet | |
| C15 | S3b | O: pending | |

Claims not used in this script: C6 (abbreviation typing, shown only in the Devpost text unless time allows) and C11 (webcam gaze, experimental; omit unless test K passes, then state `[K_ACCURACY]`).

Never say: medical-grade eye tracking, native mobile on-device AI, "Gemini Nano 4", or that third-party packages are GPL-relicensed. Never show a real person's data without consent.

## Review

| Item | Result |
| --- | --- |
| T23 desktop run complete, claims table updated | Pending |
| Test N export attached, numbers copied | Pending |
| Conditional segments resolved | Pending |
| Read-aloud time (stopwatch) | Pending |
| Final review by owner | **Pending** |
