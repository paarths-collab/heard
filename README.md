# Heard

**Your words, your choice, your voice.**

Heard helps people who cannot speak easily answer family and caregivers. It turns a question into short reply choices. **Only the person's confirmed selection makes the device speak.**

**[Open the live demo](https://heard-phi.vercel.app/)** · **[Judge walkthrough](docs/setup/judges.md)** · **[Run locally](docs/setup/development.md)**

## One conversation

```mermaid
flowchart LR
    A[Family asks a question] --> B[Heard offers short replies]
    B --> C[Person chooses a reply]
    C --> D[Device speaks their choice]
```

Try **More → Demo & how it works** for a sample tea conversation. No microphone, camera, account or Arduino is needed for that walkthrough. Generated choices require an available local model or consented cloud AI; essential phrases and the keyboard remain available without AI.

## What to explore

| Feature | What it helps with |
| --- | --- |
| Hybrid replies | Firebase AI Logic routes generation to on-device Gemini Nano or cloud Gemini, subject to consent. |
| Keyboard and saved phrases | Spell a message, use shortcuts or choose a frequent phrase with a picture. |
| Patient-controlled memory | Keep confirmed preferences and selected replies locally; review or delete them. Memory lookup currently uses keywords. |
| Family support | Pair a caregiver to edit phrases and acknowledge help alerts while their page is open. |
| Accessible controls | Pointer dwell, switch scanning, head control and experimental webcam gaze share a selection controller. |
| Arduino Hardware Lab | Try the shipped Uno firmware with virtual SELECT, NEXT and HELP buttons—no USB hardware required. |
| Offline essentials | After the production app is cached, essential phrases and manual spelling work without network or AI. Offline speech needs a local voice. |

## Explore the project

- **[Judge walkthrough](docs/setup/judges.md)** — a short clickthrough, optional features and verified limitations.
- **[Architecture and privacy](docs/architecture.md)** — AI routing, memory, caregiver workflow and the Firebase backend.
- **[Hardware guide](firmware/README.md)** — switch-box illustration, exact wiring, firmware and browser simulation.
- **[Development](docs/setup/development.md)** and **[hosting](docs/setup/hosting.md)** — setup, tests and deployment.
- **[Demo images and script](demo-video/README.md)** — assets for the presentation.
- **[Verification evidence](docs/reports/T32.md)** — recorded tests, timings and checks still outstanding.

## Current demo status

Vercel guest navigation, keyboard and Hardware Lab have been exercised. Cloud replies were verified on Firebase Hosting; the new Vercel hostname still needs a successful App Check retest. The [Firebase fallback](https://communication-assistant-c59b8.web.app/) remains available. Four cloud requests took **3.2–4.1 seconds**; this is an observed sample, not a guarantee. Mobile and desktop layouts were checked. Real-camera accuracy, audible output on the presentation device and the production two-account caregiver flow still need manual verification. Nano 4 specifically has not been independently confirmed on the demo device.

Reply generation uses Firebase AI Logic. Optional webcam tracking uses local MediaPipe/WebGazer; it is separate from reply generation. See the [judge guide](docs/setup/judges.md#verification-and-limits) for the remaining hackathon interpretation question.

Built with Next.js, React, Firebase and Arduino. **[GPL-3.0-or-later](LICENSE)** · [Third-party notices](THIRD_PARTY_NOTICES.md)
