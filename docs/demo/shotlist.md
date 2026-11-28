# Demo shot list (template)

**Status: draft template. Final review pending.** Each shot names the claims it shows from [`acceptance.md`](../testing/acceptance.md#allowed-claims). Today every T23 desktop result is pending, so every claim-bearing shot is **conditional**. Record a shot only after its required tests pass; otherwise skip it and use the fallback in [`script.md`](script.md).

## Common setup

- Communicator laptop: desktop Chrome 139 or later, webcam, microphone, speakers. Record `chrome://version` in the shot log.
- Build: production build (`npm run build`, `npm run preview`) or the live `[HOSTING_URL]`. Never the dev server (offline shots need the service worker).
- Data: fictional only. Profile name "Sam", caregiver "Dad". No real names, emails or phrases unless the person consented in writing.
- Screen: hide bookmarks, other tabs, notifications and the Google account avatar/email. Crop or blur any email shown in the Google sign-in popup.
- Never show `.env.local`, App Check debug tokens or the Firebase console API key page.
- DevTools Network panel (filter `firebasevertexai`) may appear briefly in S4 and S5 to show where requests go. Close it in other shots.
- Webcam picture-in-picture of Sam's head is optional for head-control shots; it makes the hands-free claim visible.

Browser profiles:

| Profile | Purpose | State |
| --- | --- | --- |
| **P1 Communicator** | Main laptop profile | Signed in as the demo owner account, Setup finished, Chrome's built-in Gemini Nano prepared (**Ready on this device**), English local voice selected and **Check offline voice** passed, head control calibrated |
| **P2 No-model** | Fallback and judge shots | Fresh Chrome profile (or second machine) where on-device AI is unavailable |
| **Phone** | Caregiver | Mobile browser, second Google account, paired through **Settings → Caregivers → Add caregiver** before recording (or record pairing as B-roll) |

## Shots

| Shot | Time | Profile / device | Network | Input method | Privacy mode and consents | Action on screen | Requires (claims / tests) | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | 0:00–0:20 | P1 | Online | None (static) | Private | Home with Essentials and the reply area visible; slow pan. No capability shown | None | Can record |
| S2 | 0:20–0:55 | P1 | Online | Head control, gesture **Mouth open**, 600 ms hold | Smart Hybrid or Cloud Enhanced, **Cloud audio on**, **Cloud text** as tested in C/D | **Start listening**; visitor asks "Sam, would you like a cup of tea?"; transcript appears; up to four suggestions with source badges; hold 3 s silent; Sam turns to a reply and opens mouth until the ring completes; laptop speaks it once; **Stop** | C1 (A), C3 (C, H), C4 (D), C5 (E, L) | Conditional, pending |
| S3 | 0:55–1:25 | Phone, then P1 | Online, both devices | Phone: touch (caregiver). P1: head control | P1: any | Split screen. Phone: create "Can you open the window?", code `q7`, pin, wait for **Saved**. Laptop: phrase appears under Essentials without reload; Sam selects it hands-free; it is spoken | C2 (B), C1 (A) | Conditional, pending |
| S3b | optional, 15 s | P1 and phone | Online, both devices, rules deployed | P1: head control. Phone: touch | P1: any | Split screen. Laptop: Sam selects **I need help.**; beeps, phrase spoken, "Help alert sent to family." Phone: red banner "Sam needs help"; tap **I'm on my way**. Laptop: "Family saw your help alert." | C15 (O) | Conditional, pending |
| S4a | 1:25–1:40 | P1 | **OS network off** (Wi-Fi off, not only DevTools); show the OS indicator | Head control or switch | Private | Reload the page offline; app shell loads; select a pinned phrase; spoken by the local voice | C10 (J) | Conditional, pending |
| S4b | 1:40–1:55 | P1 | OS network off, after the S4a reload | Head control or switch | **Private** | Ask a question with verified local transcription. Select the reply with the **Device AI** badge and let the laptop speak it. | C7 (G), C13 (G plus offline AI steps 3 and 4) | Conditional, pending. Requires offline AI and local transcription after reload. |
| S5a | 1:55–2:15 | P1, then P2 | Online | Pointer dwell (P2), head (P1) | **Smart Hybrid**, **Cloud text on**, Cloud audio off | P1: generate, **Device AI** badge, no `firebasevertexai` request. P2: same request, **Cloud AI** badge, one request in DevTools | C7 (G), C8 (H), C9 (I) | Conditional, pending |
| S5b | 2:15–2:25 | P2 | Online | Pointer dwell | Private, then Smart Hybrid via consent | Message "On-device AI isn't available in this browser. Saved communication still works."; speak **I need help.**; **Allow Cloud AI Predictions**; confirm consent; Cloud AI badge appears | C12 (M) | Conditional, pending |
| S6 | 2:25–2:45 | P1 | Online | Pointer | Any | **Settings → AI Dashboard** (`/ai`) → **View results**: comparison of both routes from the test N run. Numbers on screen must match the export | C14 (N) | Conditional, pending. No export exists yet |
| S7 | 2:45–3:00 | Slide | n/a | n/a | n/a | Architecture diagram: browser (React, MediaPipe, WebGazer, Web Speech) → Firebase AI Logic hybrid (Chrome's built-in Gemini Nano on device, `gemini-4-hydrogen` in cloud) · Firestore · Authentication · App Check · Hosting. End card with Heard and `[HOSTING_URL]` | None | Prepared: open `docs/demo/architecture.html` full screen in Chrome; replace `[HOSTING_URL]` after deploy |

## Optional B-roll

Use only if the matching claim is allowed and time remains.

| Shot | Setup | Requires |
| --- | --- | --- |
| B1 Switch scanning | P1, online, switch (Space/Enter or USB switch), Private | C1 (A) |
| B2 Abbreviation `iwgtb` | P1, online, switch or head, Private (Device AI) or Cloud Enhanced (Cloud AI) | C6 (F) and C7 or C8 for the badge shown |
| B3 Webcam gaze | P1, online, webcam gaze after nine-point calibration, Private | C11 (K); caption with `[K_ACCURACY]` and "experimental" |
| B4 Pairing QR | P1 and Phone, online | C2 (B) |

## Shot log

Fill during recording.

| Shot | Take | Date | Chrome version | Network | Input | Privacy mode | Result | File name (stored outside the repository) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | |
