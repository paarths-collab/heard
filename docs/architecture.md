# How Heard works

[Back to Heard](../README.md) · [Try the demo](setup/judges.md) · [Hardware](../firmware/README.md)

## From a question to speech

A helper can type a question or explicitly start microphone listening. Heard produces choices; the communicator decides what to say. Generating a reply never triggers speech.

```mermaid
flowchart TD
    Q[Typed question or consented transcription] --> G[AI consent gate]
    G --> F[Firebase AI Logic]
    F --> N[On-device Gemini Nano]
    F --> C[Cloud Gemini]
    N --> R[Reply tiles with source badges]
    C --> R
    P[Saved phrases and local keyboard] --> R
    R --> S[SelectionController confirms the choice]
    I[Pointer / switch / head / gaze] --> S
    S --> V[Device speech output]
    S --> M[Optional selected-reply memory]
```

**Device AI** and **Cloud AI** badges identify the inference source reported by the SDK. Saved choices are labelled separately. The keyboard also supports AI abbreviation expansion; choosing an expansion fills the draft, and **Speak** reads it aloud.

## AI and consent

| Mode | Text generation |
| --- | --- |
| Private | On-device only. If unavailable, use essential phrases and manual spelling. |
| Smart Hybrid | Device first; cloud fallback only with cloud-text consent. |
| Cloud Enhanced | Cloud generation requires cloud-text consent. |

Cloud audio and sharing personalization with cloud AI have separate permissions. Helper voice navigation uses local speech recognition. Browser support and a downloaded language pack may be required. Webcam head/eye tracking uses MediaPipe/WebGazer locally, separately from Firebase reply generation.

Private mode governs **AI inference**; it is not a promise that a signed-in app makes no network requests. Account and approved-phrase synchronization use Firebase independently.

## Memory under the person's control

```mermaid
flowchart LR
    A[Person confirms a note or chooses a reply] --> B[Local account-scoped memory]
    B --> C[Keyword lookup and selection frequency]
    C --> D[Relevant context for reply choices]
    B --> E[Review or delete in Settings]
```

Suggestions merely shown are never learned. **Get to know me** collects confirmed preferences and routines. Guest memory lasts for the visit; signed-in memory stays on that device under the account. The current runtime uses keyword retrieval, not a separate embedding model. This is personalization, not model training. Sharing this context in cloud prompts requires permission.

## Family support

```mermaid
sequenceDiagram
    participant P as Communicator
    participant F as Firebase
    participant C as Caregiver page
    P->>F: Create a short-lived invite
    C->>F: Sign in and redeem invite
    F-->>C: Allow approved phrase management
    P->>F: Raise help alert
    F-->>C: Show live alert while page is open
    C->>F: Acknowledge alert
    F-->>P: Family saw your help alert
    P->>F: I'm OK now — clear alert
```

Pairing uses a single-use, ten-minute invite and Firestore Security Rules. The owner can revoke access. A failed alert must be shown as failed, with a retry option. This is an in-app caregiver feature, not an emergency service or guaranteed background phone notification.

## Hosting, backend and offline use

| Layer | Responsibility |
| --- | --- |
| Firebase Hosting | Serves the Next.js static export and PWA assets. |
| Firebase AI Logic + App Check | Runs consented generation and protects access to the cloud AI service. |
| Firebase Auth + Firestore | Accounts, approved phrases, caregiver permissions and help alerts. No custom server or Cloud Functions are required by this implementation. |
| IndexedDB + service worker | Local preferences/history and cached app assets. Firestore maintains its own phrase cache. |
| Device APIs | Speech, microphone, camera and optional USB serial. |

The app does not persist audio, camera frames or conversation transcripts in Firestore. Consented cloud inference can receive text or audio for processing; that is different from saving it as app data. AI responses are not cached by the service worker.

Load the production app online first and let caching finish. Essential phrases, shortcuts and manual spelling then work offline. Offline speech requires an installed local voice. Offline AI additionally requires a ready on-device model.

## Find the implementation

| Folder | Responsibility |
| --- | --- |
| `src/ai/` | Firebase model calls, consent, prompts and response validation |
| `src/accessibility/` | Selection controller, input adapters and calibration |
| `src/communication/` | Phrases, keyboard, memory and speech |
| `src/listening/` | Microphone and transcription coordination |
| `src/firebase/` | Auth, App Check, phrase sync, pairing and alerts |
| `src/app/` | Screens, navigation and PWA update interface |
| `firmware/` | Uno source, build instructions and circuit definition |

See the [verification report](reports/T32.md) for evidence and unresolved device checks.
