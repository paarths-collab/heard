# Offline reload and speech (test J)

## Prepare the communicator online

1. Use a dedicated desktop Chrome test profile, a configured Firebase test project or emulator, an English OS voice installed on the device and audible speakers. Record the build, OS and Chrome version. Run `npm ci`, `npm run build` and `npm run preview`. Open the printed localhost URL, or serve the same build over HTTPS.
2. Sign in as the profile owner and complete setup. Pin a distinctive test phrase in one of the first four positions. Wait for synchronization and confirm its exact text under **Home → Essentials**. The built-in phrases in an unconfigured session also exercise the shell, but a distinct synchronized phrase proves Firestore persistence.
3. In DevTools **Application → Service Workers**, wait for the worker to activate. In the page console check that `navigator.serviceWorker.controller?.scriptURL` ends in `/sw.js`. Leave **Bypass for network** and **Update on reload** unchecked. Under **Cache Storage**, check for the HTML, Next.js chunks (including WebGazer), manifest, icons, MediaPipe WASM and `face_landmarker.task`. Phrase records live in Firestore's IndexedDB cache.
4. Inspect `speechSynthesis.getVoices()` in the console. If the list is empty, wait for `voiceschanged` and repeat. Choose an installed English voice with `localService === true` in Settings. Record its name, language and voice URI.

## Reload and speak offline

1. Set DevTools **Network → Offline** and disconnect the device's network for the audible voice test. Keep the same tab, profile and origin. Use a normal reload of Home.
2. Confirm Home renders with the distinctive pinned phrase, including its saved text. Listen for silence until selecting a speech action. Open Phrase Library, reload that route offline, then return Home.
3. In the voice settings, run the offline voice test and listen for the complete sample. Confirm the selected voice uses a local service. Only mark the voice offline-ready after hearing it while disconnected.
4. With the same voice selected, activate the pinned phrase through a supported input method. Confirm the display and audible words match the saved phrase. Record the voice, input method and outcome. Silent playback, an empty voice list or a fallback to a different voice leaves J unverified.
5. Check a saved shortcut and manual keyboard entry offline on builds that include those screens. Restore connectivity and confirm phrase updates resume without changing the saved text unexpectedly.

## Offline AI (spec §10)

1. On a supported Chrome profile, initialize App Check and Firebase AI Logic online. Use the app's prepare-model action to download and initialize Chrome's built-in Gemini Nano.
2. In Private mode, generate a real text reply and record the reported inference source. Confirm on-device inference. Use separate short prompts for each attempt.
3. Disable all networking, keep the loaded page open and request another reply. Record the result or exact error and any App Check refresh failure.
4. Reload the production app while disconnected. Check Home, then attempt a third local reply. Record the result and actual source or exact error, including any startup failure. Verify essential phrase selection still works if inference fails.
5. Record all three outcomes in the T02 measurements. The spike can measure an already-loaded model. The disconnected reload requires the production app with the real AI service integrated. [T02 results](../spikes/RESULTS.md)

## Cache boundary and updates

1. While online and controlling the app, inspect the Network panel during normal phrase synchronization and authorized AI or App Check requests. Check the response source and Cache Storage. The worker should contain only same-origin build files. While offline, fresh API requests should fail at the network and never return a cached API response or the SPA HTML. Use a test profile and omit credentials, tokens and phrase text from shared logs.
2. Open a second app tab online. Keep a communication screen active in the first tab. Serve a second production build with a visible version difference at the same origin. Use **Application → Service Workers → Update** to start the check. Leave the waiting worker in place.
3. Continue using the first tab. Confirm the update leaves its screen, focus and conversation intact. Select **Update available. Reload now** in the second tab (in gaze mode, open Settings). Only the accepting tab should reload. Confirm it loads the second build and the first tab stays on its existing screen.

Record each result as pass, fail or not run, with a reason. Report J separately from offline AI. Include the offline reload, heard phrase, voice verification and cache checks in the acceptance report.
