# Try Heard in five minutes

Open the app URL from the submission in desktop Chrome. Start as a guest in **Private** mode. You can click the tiles or hover until the selection ring completes. The walkthrough works with the on-screen controls and leaves the microphone and camera off.

Before presenting, open **More → Demo & how it works** and run the sample once on the presentation laptop. Check the speakers by selecting a reply. The built-in Yes/No choices are available while the local model loads. If generation times out, use **Next reply page** to reach **Retry**. A reply labelled **Device AI** comes from a completed on-device request.

1. **Try a conversation.** Choose **Try a demo conversation** on Welcome. You can reopen Welcome at `/?panel=welcome` on the app's origin. Heard supplies the sample question **“Would you like some tea?”**. **Yes.** and **No.** are ready while AI works. If Nano is ready, look for a **Device AI** badge on a reply generated in this browser.
2. **Choose what to say.** Select a reply and look at the message above the choices. The board stays silent until you select. With an available speech voice, you can hear the words you chose. If you need to check audio, open **Settings → Devices and voice → Audio output → Speak sample**.
3. **Spell a message.** Open **Keyboard → Letters → H–N** and select **H**. If the screen splits that group again, choose **H–J** first. Repeat for **I**. The draft shows `hi`. Choose **Message controls → Editing → Speak** when ready.
4. **Choose what Heard remembers.** Open **Settings → Privacy and AI → Personalization → Get to know me**. Use **More options** to reach later settings tiles. Pick a reply style and select the **I like tea without sugar.** note on the drinks step. Choose **Skip this** for the remaining topics, then **Finish**. In **Personalization → Preferences and routines**, open the note to review it or choose **Forget note**. Guest notes stay in the current visit. Signed-in notes stay on this device under that account.
5. **Try the switch box.** Open **More → Hardware Lab**. Hold **NEXT** briefly to advance the highlight, then hold **SELECT** briefly to choose the highlighted phrase. The demo shows the selected message and **Firmware messages** shows each event. The lab runs the Arduino firmware in your browser with on-screen buttons.

## What else you can try

| What Heard includes | Where to try it |
| --- | --- |
| Saved phrases, pictures, shortcuts and keyboard predictions | Open **Phrases** to choose a saved message. Use **Keyboard** to spell, enter a saved code or choose a prediction. Open **Settings → Profile → Phrase pictures** to try symbols. |
| Rest, wake, repeat and stop | From **Essentials → More**, use **More options** to find **Controls**, then choose **Rest** or **Speech controls**. |
| Live listening and helper voice commands | Use **Conversation → Microphone controls → Microphone setup** to test the mic and download English speech if offered. When local transcription is ready, use **Start conversation** for a live question or **Voice** in the navigation for a local helper command. |
| Head, eye and switch access | Choose an input at **Settings → Access → Input method**. The Space key can select in **Switch scanning**. **More → Gaze Lab** uses your camera to calibrate nine dots and measure four targets. |
| Patient-controlled memory | Review or remove confirmed notes in **Personalization** and review chosen replies in **Settings → Privacy and AI → What Heard remembers**. |
| Family pairing and help alerts | **Settings → Caregivers → Add caregiver** creates a link for a second account. On the **Caregiver** page, manage phrases and photos and respond to help while that page is open. The sender can clear an alert with **I'm OK now**. |
| Guest, Google account and offline use | Try Home as a guest or open **Settings → Profile → Account**. Once the production app finishes caching after an online load, the board can open offline. Installed local voices support offline speech. |

## AI and privacy

**Settings → Privacy and AI → Privacy** offers **Private**, **Smart Hybrid** and **Cloud Enhanced**. Private processes AI requests on-device. Smart Hybrid can fall back to cloud AI with text consent. Cloud Enhanced uses cloud AI with that consent. Audio and personalization each have their own permission.

To run the test set, prepare Nano in **Settings → Privacy and AI → On-device AI**, then choose **More → AI Dashboard → Run on device**. One local Chrome run completed all 35 fictional items. Automatic scoring before human review found 4 of 20 reply matches and 5 of 15 abbreviation matches, with a median of 3.34 seconds and a 95th percentile of 6.04 seconds. A cloud run requires working Firebase App Check and explicit cloud text consent. Production cloud results are pending.

Local Chrome verified the guest walkthrough and Arduino emulator. Pairing, phrase sync and the help alert round trip were exercised against local Firebase emulators. Live speech and camera performance depend on the presentation setup. [Verification report](../reports/T32.md)
