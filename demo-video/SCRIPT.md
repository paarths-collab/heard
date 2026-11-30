# Heard — demo video script (target 2:56)

Live demo: https://heard-phi.vercel.app/

Every screen shown is the real app. The Hardware Lab is labelled as a browser emulator.

---

## INTRO (0:00–0:22)

*Screen: title card "Heard: Your words, your choice, your voice."*

Many people understand every word around them, but can't speak — after a stroke, with ALS, or on a ventilator. Heard gives them their voice back.

Heard is a communication app. Family talk normally, Heard offers short replies, the person chooses one, and Heard says it out loud.

---

## PART 1: MY VOICE (0:22–1:10)

*Screen: Welcome → Try a demo conversation. The question "Would you like some tea?" appears with Yes / No.*

A family member asks, "Would you like some tea?" Quick answers like Yes and No appear instantly, with no AI needed.

*Screen: replies with the "Device AI" badge appear.*

Then Gemini Nano, running inside Chrome on this laptop, writes replies that fit the question. Nothing leaves the device.

*Screen: the pointer holds on a reply, the ring fills, and the device speaks it.*

The person chooses — and only then does Heard speak. Never on its own.

*Screen: Phrase Library → Essentials, with picture tiles.*

Important, everyday messages are one tile away, with pictures and shortcut codes.

---

## PART 2: MY MEMORY (1:10–1:42)

*Screen: Personalization → a helper types a note, then "Remember this" is selected.*

Heard has a special memory system. Family can add the person's frequent words and phrases from their own phone, and write down routines and preferences — so the person doesn't have to type them. The person confirms everything Heard remembers.

*Screen: What Heard remembers, showing the reply just chosen.*

Heard also learns from the replies the person actually chooses, and keeps that memory on the device.

*Screen: History → Delete history.*

They can review or delete everything, and cloud AI sees it only with permission.

---

## PART 3: MY ACCESS AND FAMILY (1:42–2:12)

*Screen: Input method settings, then Gaze Lab.*

Every screen works with pointer dwell, switch scanning, head control or webcam eye gaze. Webcam tracking runs locally in the browser; reply generation runs through Firebase AI Logic.

*Screen: Hardware Lab, labelled "Browser emulator of the real Arduino firmware". Press NEXT, NEXT, SELECT, and it speaks.*

Our Arduino switch box has three big buttons: Select, Next, and a one-second Help hold. Here its real firmware runs in a browser emulator.

*Screen: the "I need help." tile is selected.*

One tile asks for help. A paired caregiver sees the alert, acknowledges it, and "I'm OK now" cancels it.

---

## PART 4: HYBRID AI, PRIVACY AND RELIABILITY (2:12–2:47)

*Screen: Settings → Privacy, mode "Private". Demo question → replies with the "Device AI" badge.*

Heard's reply generation runs through Firebase AI Logic's hybrid inference. In Private mode, Gemini Nano answers right on this laptop — even with no internet.

*Screen: Change privacy mode → Cloud Enhanced → the same question → replies with the "Cloud AI" badge.*

Switch to Cloud Enhanced, and the same question goes to Gemini in the cloud through Firebase AI Logic. Smart Hybrid does both: the device first, the cloud as backup. The cloud is used only with permission, and App Check protects it.

*Screen: Keyboard. Pick C, Y, C, M, then Predictions shows Cloud AI sentences.*

Typing is slow, so even just first letters, C, Y, C, M, become full sentences to choose from.

*Screen: Home board with essential phrase tiles.*

On phones, where there's no on-device model, Heard works in the browser with cloud AI. And essential phrases and the keyboard work offline, with no AI at all.

---

## OUTRO (2:47–2:56)

*Screen: closing card "Heard · Open source · github.com/paarths-collab/heard".*

Heard is open source. Your words, your choice, your voice.

---

### Notes

- Narrator voice: ElevenLabs "Daniel", sped up 17% to fit 3:00. Heard's own spoken replies use the Mac's Samantha voice.
- The keyboard expansion is shown with Cloud AI: on-device Nano gave a poor expansion for "cycm" in testing, so the line names no exact sentence.
- Say "Gemini Nano" with no version number: the recording Chrome has Gemini Nano v3 (nano_v3_gpu, 2025.8.8.1141). Gemma 4 components are listed but not installed.
- Reply generation runs through Firebase AI Logic. Webcam head and eye tracking uses local MediaPipe/WebGazer separately. Memory retrieval currently uses local keyword matching; the Transformers.js embedding model is not loaded.

- Shown working on screen: on-device AI replies, keyboard expansion, memory, privacy modes and the Hardware Lab.
- The hosted demo uses production App Check. Enable cloud-text consent before recording the Cloud AI reply in Part 4; local debug builds need their own App Check setup.
- Described as capabilities, not shown live: microphone, helper voice commands, head and gaze tracking, the physical Arduino, caregiver phrase sharing and alerts, and use on phones.
- Cut to fit 3:00: the speech controls line, the app-install line, the AI Dashboard line, "Family can talk naturally once a conversation starts", and the helper voice command line.
