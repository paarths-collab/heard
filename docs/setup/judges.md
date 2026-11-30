# Try Heard in five minutes

**[Open Heard](https://heard-phi.vercel.app/)** in desktop Chrome. Start as a guest. The core walkthrough needs no account, microphone, camera or USB board.

**Deployment check:** Vercel pages, keyboard and Hardware Lab work. Cloud replies on this new hostname are awaiting a successful App Check retest after domain authorization. For a cloud demo meanwhile, use the [Firebase fallback](https://communication-assistant-c59b8.web.app/).

[Overview](../../README.md) · [Architecture](../architecture.md) · [Hardware](../../firmware/README.md)

## Demo flow

```mermaid
flowchart LR
    A[Open demo as guest] --> B[Try the tea conversation]
    B --> C[Choose a reply to speak]
    C --> D[Spell with Keyboard]
    D --> E[Confirm a memory note]
    E --> F[Try Arduino Hardware Lab]
```

**[Start the sample conversation](https://heard-phi.vercel.app/?panel=welcome)** → **[Keyboard](https://heard-phi.vercel.app/keyboard)** → **[Settings and memory](https://heard-phi.vercel.app/settings)** → **[Hardware Lab](https://heard-phi.vercel.app/hardware-lab)**.

Follow these steps on the same device. Open **More → AI Dashboard** afterward if you want to inspect AI evaluation separately.

## The core walkthrough

| Step | What to do | What it demonstrates |
| --- | --- | --- |
| 1. Start a conversation | Choose **Try a demo conversation**, or reopen **More → Demo & how it works**. The sample asks “Would you like some tea?” | Short reply choices reduce spelling effort. Built-in Yes/No choices are available while AI prepares. |
| 2. Choose a reply | Select a tile by clicking or holding the pointer until its ring completes. | Only selection triggers speech. Look for the selected message and its source badge. |
| 3. Spell a message | Open **Keyboard → Letters**, choose letters, then **Message controls → Editing → Speak**. | Manual communication remains available without AI. |
| 4. Add a preference | Open **Settings → Privacy and AI → Personalization → Get to know me**. Confirm a note, finish the prompts, then review it under **Preferences and routines**. | The person controls memory and can forget a note. |
| 5. Try the switch box | Open **More → Hardware Lab**. Press and release **NEXT**, then **SELECT**. Hold **HELP** for one second. | The browser runs the shipped Uno firmware and shows its serial events. No physical Arduino is required. |

The Hardware Lab's HELP event demonstrates the firmware; it does not by itself prove delivery to a caregiver device.

## Show hybrid AI

For **Device AI**, prepare the on-device model in **Settings → Privacy and AI → On-device AI**. On a supported Chrome device, the hackathon setup calls for the **Gemma 4 for Built-in AI** flag and Gemini Nano 4. Download/preparation requires an online setup; model readiness depends on the device. [Official Chrome setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)

For **Cloud AI**, choose **Cloud Enhanced** in Privacy settings and explicitly enable **Cloud text**. Keep cloud audio off for a typed/sample-question demo. Return to the sample conversation and look for a **Cloud AI** badge on generated choices. **Smart Hybrid** prefers the device and permits cloud fallback only with consent.

If generation fails, use the available essential choices or **Next reply page → Retry**. Do not label a saved choice as a generated AI reply.

## Optional features

| Feature | Where to explore | What it needs |
| --- | --- | --- |
| Frequent phrases, pictures and shortcuts | **Phrases**, **Keyboard**, and **Settings → Profile → Phrase pictures** | Guest essentials or synced saved phrases |
| Repeat, stop and rest | **Essentials → More → More options → Controls / Speech controls** | A selected message for repeat |
| Family conversation | **Conversation → Microphone controls → Microphone setup** | Microphone permission and available transcription |
| Helper voice navigation | **Voice** in navigation | Supported local speech recognition and language pack |
| Head / eye / switch access | **Settings → Access → Input method**; **More → Gaze Lab** | Camera calibration for head/gaze; switch scanning can use Space |
| Family pairing and help alerts | **Settings → Caregivers → Add caregiver**, then open the invite with a second account | Two signed-in accounts, network and an open Caregiver page |
| Memory review and deletion | **Settings → Privacy and AI → What Heard remembers** | Previously selected replies; preferences have their own review screen |
| Offline essentials | Load the production app online, wait for caching, then disconnect | Cached app; local voice for audible offline speech |
| AI comparison | **More → AI Dashboard** | Ready local model and/or consented cloud access |

## Verification and limits

- **Observed on the hosted demo:** cloud-generated replies, guest navigation, Hardware Lab events, responsive layouts at 360/390 px mobile widths and 1440 px desktop width. Four cloud requests took 3.2–4.1 seconds; this is not a latency guarantee.
- **Observed locally:** on-device requests completed; pairing, phrase sync and alert acknowledgement were exercised with Firebase emulators. This does not establish production two-account readiness.
- **Still needs presenter verification:** audible speech, live microphone accuracy, real-camera tracking, hosted offline reload and the production caregiver round trip. Nano 4 specifically remains unconfirmed on the presentation device. Physical Arduino assembly/upload has not been demonstrated.
- **Hackathon interpretation remains open:** the FAQ requires app AI inference through Firebase AI Logic. Reply generation follows that path, but optional webcam tracking uses MediaPipe/WebGazer. No organizer exemption has been recorded. [Official FAQ](https://firebasehybridaihackathon.devpost.com/details/faqs)

Before recording, run the chosen path once on the presentation device and listen to a selected reply. Use the [video script and images](../../demo-video/README.md); describe unshown capabilities accurately. Detailed results are in the [verification report](../reports/T32.md).
