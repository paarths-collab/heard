import { useEffect, useRef, useState } from "react";
import type { InputMethod } from "../contracts";
import { TileSection } from "../app/components/TileSection";
import { useServices } from "../app/services/ServicesProvider";
import {
  installLocalSpeech,
  localSpeechStatus,
  openMicrophone,
  recordingMime,
  type LocalSpeechStatus,
} from "./audio";

const labels: Record<LocalSpeechStatus | "checking", string> = {
  checking: "Checking on-device English transcription…",
  available: "On-device English transcription is ready.",
  downloadable: "English transcription needs a one-time language download.",
  downloading:
    "The English language pack is downloading. Check again when it finishes.",
  unsupported:
    "This browser does not expose on-device speech recognition. Try this address in desktop Google Chrome, or allow cloud audio below.",
  unavailable:
    "This browser cannot provide an on-device English language pack. You can use cloud audio with your permission.",
  error:
    "The language check or download did not finish. Click Check again. A download may require a physical click or tap from a helper.",
};

/** Setup separates hardware access, local recognition and explicit cloud consent. */
export function MicrophoneSetup({
  method,
  onClose,
}: {
  method: InputMethod | null;
  onClose(): void;
}) {
  const { preferences } = useServices();
  const [status, setStatus] = useState<LocalSpeechStatus | "checking">(
    "checking",
  );
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const cleanup = useRef<(() => void) | undefined>(undefined);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    let cancelled = false;
    void localSpeechStatus().then((next) => {
      if (!cancelled) setStatus(next);
    });
    const hidden = () => {
      if (document.hidden) cleanup.current?.();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelled = true;
      live.current = false;
      cleanup.current?.();
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);

  async function prepare() {
    setBusy(true);
    const next = await (status === "downloadable"
      ? installLocalSpeech()
      : localSpeechStatus());
    if (live.current) {
      setStatus(next);
      setBusy(false);
    }
  }

  async function testMicrophone() {
    if (cleanup.current) {
      cleanup.current();
      return;
    }
    let closed = false;
    let input: Awaited<ReturnType<typeof openMicrophone>> | undefined;
    let interval: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      closed = true;
      input?.close();
      clearInterval(interval);
      clearTimeout(timeout);
      cleanup.current = undefined;
      if (live.current) {
        setTesting(false);
        setLevel(0);
      }
    };
    cleanup.current = stop;
    setTesting(true);
    setMessage(
      "Allow microphone access if asked. This test stays on your device.",
    );
    const timeout = setTimeout(() => {
      stop();
      if (live.current)
        setMessage("Microphone test ended. You can test again.");
    }, 30000);
    try {
      input = await openMicrophone();
      if (closed) {
        input.close();
        return;
      }
      setMessage(
        "Microphone opened. Speak and check that the level moves. No audio is saved or uploaded.",
      );
      interval = setInterval(() => {
        try {
          setLevel(Math.min(100, Math.round(input!.level() * 500)));
        } catch {
          stop();
          setMessage("Microphone disconnected. Reconnect and test again.");
        }
      }, 100);
    } catch (error) {
      if (closed) return;
      stop();
      const name = error instanceof Error ? error.name : "";
      setMessage(
        name === "NotAllowedError"
          ? "Microphone access was blocked. Allow microphone access for this site and for your browser in system settings, then test again."
          : name === "NotFoundError"
            ? "No microphone was found. Connect or enable a microphone, then test again."
            : name === "NotReadableError"
              ? "The microphone could not be read. Check whether another app is using it, then test again."
              : "Could not start microphone audio. Try this address in desktop Chrome and check microphone permission, then test again.",
      );
    }
  }

  async function allowAudio() {
    setBusy(true);
    try {
      const prefs = await preferences.get();
      await preferences.update({
        privacyMode:
          prefs.privacyMode === "private" ? "smartHybrid" : prefs.privacyMode,
        // Leaving Private mode must not reactivate an older cloud-text opt-in.
        consent: {
          ...prefs.consent,
          cloudText:
            prefs.privacyMode === "private" ? false : prefs.consent.cloudText,
          cloudAudio: true,
        },
      });
      if (live.current) {
        setConfirm(false);
        setMessage(
          "Cloud audio is allowed for this account. Back to board, then Record next question. Cloud AI reply predictions have separate consent.",
        );
      }
    } catch {
      if (live.current)
        setMessage("Could not save audio permission. Please try again.");
    } finally {
      if (live.current) setBusy(false);
    }
  }

  if (confirm)
    return (
      <TileSection
        id="audio-consent"
        label="Allow cloud audio?"
        method={method}
        choices={[
          {
            id: "cancel",
            label: "Cancel",
            disabled: busy,
            onActivate: () => setConfirm(false),
          },
          {
            id: "allow",
            label: "Allow audio to Google",
            disabled: busy,
            onActivate: () => void allowAudio(),
          },
        ]}
      >
        <p>
          Recorded questions may be sent to Google’s AI service through Firebase
          for transcription when local transcription is unavailable or Cloud
          Enhanced mode is selected. The app releases the audio afterward and
          does not save audio or transcripts in Firestore. This leaves Private
          mode. This choice does not enable cloud text predictions. You can
          revoke audio permission in Settings → Privacy.
        </p>
        <p role="status">{message}</p>
      </TileSection>
    );

  return (
    <TileSection
      id="microphone-setup"
      label="Set up the microphone"
      method={method}
      choices={[
        {
          id: "test",
          label: testing ? "Stop microphone test" : "Test microphone",
          onActivate: () => void testMicrophone(),
        },
        {
          id: "local",
          label: busy
            ? "Preparing English…"
            : status === "downloadable"
              ? "Download English speech"
              : "Check again",
          disabled: busy,
          onActivate: () => void prepare(),
        },
        {
          id: "cloud",
          label: "Set up cloud audio",
          disabled: busy || !recordingMime(),
          onActivate: () => {
            cleanup.current?.();
            setMessage("");
            setConfirm(true);
          },
        },
        { id: "back", label: "Back to board", onActivate: onClose },
      ]}
    >
      <p>
        This is the patient’s communication board. A family member speaks near
        this device, and the patient chooses a reply.
      </p>
      <p>
        {recordingMime()
          ? "Audio recording is supported by this browser."
          : "Audio recording is not supported by this browser."}{" "}
        Recording and transcription are separate checks.
      </p>
      <p role="status">{labels[status]}</p>
      <meter
        aria-label="Microphone test level"
        min={0}
        max={100}
        value={level}
      />
      <p role="status">{message}</p>
    </TileSection>
  );
}
