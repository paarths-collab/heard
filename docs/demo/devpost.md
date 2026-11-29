# Devpost project text (template)

**Status: draft template. Final review pending.** T23's desktop run has not happened. Every desktop result in [`docs/testing/acceptance.md`](../testing/acceptance.md) is **pending**, so no capability claim is allowed yet.

How to use this file:

- Each sentence that states a capability carries a tag such as `{C4: D}`: the claim number and the acceptance test(s) it needs, from [Allowed claims](../testing/acceptance.md#allowed-claims). Keep the sentence only when that claim is **Allowed: Yes**. Then delete the tag before pasting into Devpost.
- Sentences tagged `{design: ...}` describe how the code is built. They cite source files or the [privacy review](../testing/privacy-review.md) and may stay, phrased as design ("is built so that"), not as a demonstrated run.
- Sentences tagged `{N: export}` contain numbers. Fill them only from the test N export; otherwise delete the sentence.
- The owner supplies the placeholder values. Keep the fictional user Sam unless a real participant consents to sharing their story.
- Never write: medical-grade eye tracking, native mobile on-device AI, "Gemini Nano 4", or that third-party packages are GPL-relicensed.

---

## Inspiration

[STORY_PLACEHOLDER — who inspired this, in two or three sentences, with consent.]

Many people who cannot speak easily also cannot type easily. Conversation moves faster than letter-by-letter spelling, and a device that talks for someone has to be trusted never to say something they did not choose. We wanted a communication assistant that runs in a normal browser, listens to the conversation, offers replies in the person's own words, and waits for them to decide.

## What it does

Heard is a browser-based communication assistant for people who have difficulty speaking or physically selecting letters.

- **Hands-free control.** The communicator selects a phrase with calibrated head movement and a mouth, brow or blink gesture, or with a single switch, without clicking. `{C1: A}` An external eye tracker that moves the pointer works through dwell selection. `{C1: A}` Webcam gaze, using on-device MediaPipe iris tracking with WebGazer as a fallback, is included as an experimental mode `{design: src/accessibility/gaze/}`; Heard also works with free system tools that move the pointer, such as Mac Head Pointer, Chromebook Face control, Camera Mouse and iOS Eye Tracking, through pointer dwell `{design: src/app/screens/Settings/AccessTools.tsx}`; an open-hardware $10 Arduino switch box connects over USB with Web Serial, and its real firmware runs in an in-browser emulator in the Hardware Lab `{design: firmware/, src/accessibility/serial/}`; [measured accuracy `[K_ACCURACY]` `{C11: K}` — otherwise omit any accuracy statement].
- **Replies to spoken questions.** With permission, a spoken question is transcribed by Gemini (`gemini-4-hydrogen`). `{C3: C, H}` The app suggests up to four replies based on the question and the communicator's own previously selected replies. `{C4: D}`
- **Nothing is said until it is chosen.** A suggestion is spoken only after the communicator selects it. `{C5: E, L}` The code routes every speech call through the shared selection controller, and the app learns only from replies that were actually selected. `{design: privacy-review.md item 4; src/accessibility/controller/}`
- **Shortened typing.** Type initials such as `iwgtb` on an accessible four-target keyboard and get full-sentence expansions like "I want to go to bed." `{C6: F}`
- **Family phrases.** Family members pair with a single-use link or QR code, then add and pin phrases from their phone; they appear on the communicator's laptop. `{C2: B}` Shortcut codes such as `q7` call up a phrase from the keyboard. `{C2: B}`
- **Works without the internet.** Saved phrases still load and speak with no connection, using a voice installed on the device. `{C10: J}` [On-device predictions also keep working offline, including after a reload. `{C13: G + offline AI steps 3 and 4}`]
- **Help reaches the family.** Selecting "I need help." plays an attention tone, speaks the phrase and alerts paired family phones, which can reply "I'm on my way". `{C15: O}` The alert carries only its status and time, never the words. `{design: firestore.rules, src/firebase/alerts.ts}` A mistaken alert is cancelled with **I'm OK now**. `{C15: O}`
- **One selection to answer.** Yes, No and One moment are offered for every question, first while AI replies are still being generated. `{C16: P}`
- **Sounds like them from day one.** An optional two-minute "Get to know me" guide sets reply style and a few preferences, each one confirmed by the person's own selection. `{C16: P}` Only replies the person actually chose are learned. `{design: privacy-review.md item 4}` Heard keeps a full memory and a compressed context memory, rebuilt after every use and sent with every request so on-device and cloud models share the same picture `{design: src/communication/memory/}`. Memory is matched by meaning on the device with Transformers.js and a small open-source embedding model, so "Are you thirsty?" finds a confirmed tea preference. `{design: src/communication/predict/semantic.ts}`
- **Without a local model.** Anyone whose browser lacks on-device AI can still use saved phrases and can opt in to cloud suggestions. `{C12: M}`

## How we built it

**Hybrid inference.** All model calls go through one module, `src/ai/`, built on Firebase AI Logic's hybrid API (`firebase/ai`). `{design: src/ai/FirebaseAIService.ts, src/ai/policy.ts}` The user picks one of three privacy modes, and a small policy function maps the mode and the user's consents to a Firebase inference mode:

- **Private** (default) maps to `ONLY_ON_DEVICE`, so it can never construct a cloud-capable request. `{design: src/ai/policy.ts; FirebaseAIService.test.ts "Private mode never creates a cloud-capable model"}`
- **Smart Hybrid** maps to `PREFER_ON_DEVICE` only when cloud text consent is on, otherwise `ONLY_ON_DEVICE`. `{design: src/ai/policy.ts}`
- **Cloud Enhanced** maps to `ONLY_IN_CLOUD` and requires cloud text consent. `{design: src/ai/policy.ts}`

On the device the model is Chrome's built-in Gemini Nano; in the cloud it is `gemini-4-hydrogen`, set through `inCloudParams.model` from one config value. `{design: spec A6, src/ai/FirebaseAIService.ts}` Replies can be generated on-device `{C7: G}`, cloud predictions use Gemini through Firebase AI Logic `{C8: H}`, and in Smart Hybrid the request tries the device first and falls back to the cloud with consent. `{C9: I}` Each suggestion shows a **Device AI** or **Cloud AI** badge read from the SDK's reported `inferenceSource`, never guessed. `{design: src/app/components/SourceBadge/; C9: I for a live demonstration}`

Audio transcription uses a separate cloud-only model instance that exists only when cloud audio consent is on; audio is never passed to the hybrid text model. `{design: spec A5; FirebaseAIService.test.ts "uses a separate cloud-only instance; audio never reaches the hybrid model"}` Prompts are bounded (the question, the configured name, the part of the day, up to three recent utterances, five relevant approved phrases and three selected replies), and responses are validated against a schema before display. `{design: src/ai/prompts.ts, src/ai/parse.ts}`

**Firebase products.** `{design: src/firebase/client.ts, firebase.json, firestore.rules}`

- **Firebase AI Logic** for hybrid on-device and cloud inference.
- **Cloud Firestore** with a persistent local cache for profiles, approved phrases and help alerts, so phrases are available offline and an alert raised offline is sent on reconnection.
- **Firebase Authentication** with Google sign-in for the communicator's profile and each caregiver.
- **Firebase App Check** with reCAPTCHA Enterprise protecting AI Logic and Firestore.
- **Firebase Hosting** for the web app.

The project runs on the free Spark plan with no Cloud Functions: caregiver pairing is a 32-byte single-use token in the URL fragment, checked entirely by Firestore Security Rules in one batch. `{design: spec A1, firestore.rules; tests/rules/pairing.test.ts passes on the emulator}`

**Input.** MediaPipe Face Landmarker for head movement and blendshape gestures, WebGazer for experimental webcam gaze, and single-switch scanning, all feeding one selection controller. A service worker (`vite-plugin-pwa`) precaches the app shell and tracking models. `{design: src/accessibility/, vite.config.ts}` Audio, camera frames and transcripts are never stored in Firestore or any cloud service. `{design: privacy-review.md}`

**Evaluation.** An AI Dashboard runs a fixed set of 20 spoken-question items and 15 abbreviations on both routes and exports the results. `{design: src/evaluation/, docs/eval/testset.json}` [On the device, an acceptable reply appeared in the top four in [N_REPLY_HIT_DEVICE] of 20 items, and in the cloud in [N_REPLY_HIT_CLOUD]. Abbreviation hit rates were [N_ABBR_HIT_DEVICE] and [N_ABBR_HIT_CLOUD] of 15. Median latency was [N_MEDIAN_MS_DEVICE] ms on the device and [N_MEDIAN_MS_CLOUD] ms in the cloud (95th percentile [N_P95_MS_DEVICE] ms and [N_P95_MS_CLOUD] ms). Compared with spelling letter by letter, a message took [N_SELECTIONS_SAVED] fewer selections. `{N: export file [EXPORT_FILE]}`]

## Challenges we ran into

- **Never speaking by accident.** Head tracking loss, a bad transcript or a late model response must never trigger speech. Every partial gesture is cancelled on tracking loss, and superseded requests are aborted. `{design: privacy-review.md; L automated evidence}` [Confirmed on hardware. `{C5: E, L}`]
- **Head gestures for slow movers.** Returning to neutral after each move caused accidental selections, so we separated movement (turns with hold time and hysteresis) from selection (a held facial gesture with a visible progress ring). `{design: spec A3, src/accessibility/head/}`
- **Pairing on the free plan.** Without Cloud Functions, the invite check had to live entirely in Security Rules. `{design: spec A1}`
- **Webcam gaze accuracy.** Webcam gaze needs four-target layouts and validation before use, so it stays experimental. `{design: spec A2, A7}`
- [Owner: add real issues found during the T23 desktop run, from the Failures and fixes table in `acceptance.md`.]

## Accomplishments that we're proud of

- A privacy model where the default sends nothing to the cloud, and every cloud path needs its own explicit consent. `{design: src/ai/policy.ts, privacy-review.md}`
- Saved communication that does not depend on AI at all. `{design}` [It also works with the network off. `{C10: J}`]
- [Hands-free conversation from spoken question to spoken answer. `{C1: A; C3: C, H; C4: D; C5: E, L}`]
- An evaluation screen that measures both routes on the same items. `{design: src/evaluation/}` [Fill with a real result. `{N}`]

## What we learned

- On-device and cloud models are complementary: the device keeps text private and available offline [`{C13}`], and the cloud helps people whose hardware cannot run a local model [`{C12: M}`].
- Showing where each answer came from builds trust; the badge has to come from the SDK's reported source, not from a guess. `{design}`
- Accessibility constraints (four large targets, no layout shift during a selection) shaped every screen. `{design: AGENTS.md accessibility rules}`
- [Owner: add lessons from the desktop run and the evaluation numbers.]

## What's next

- Measure with real users who use AAC, with consent, and tune the defaults.
- Local transcription where the browser supports it, so listening can stay on the device.
- More languages and voices.
- [Owner: follow-ups from failed or pending acceptance tests.]

## Built with

React, TypeScript, Next.js, Firebase AI Logic, Chrome's built-in Gemini Nano, Gemini (`gemini-4-hydrogen`), Cloud Firestore, Firebase Authentication, Firebase App Check, reCAPTCHA Enterprise, Firebase Hosting, MediaPipe Tasks Vision, WebGazer, Web Speech API, Transformers.js with all-MiniLM-L6-v2 (on-device memory matching), IndexedDB (`idb`), vite-plugin-pwa, Zod, Vitest, Testing Library.

## Links

- Try it: `[HOSTING_URL]` `{C12: M — judge walkthrough on the live URL}`
- Video: `[YOUTUBE_URL]`
- Code: `[REPOSITORY_URL]` (GPL-3.0-or-later)

---

## Review

| Item | Result |
| --- | --- |
| Every `{C…}` sentence checked against the Allowed column | Pending |
| Every number copied from the test N export | Pending; no export yet |
| Tags and unused bracketed text removed before pasting | Pending |
| Final review by owner | **Pending** |
