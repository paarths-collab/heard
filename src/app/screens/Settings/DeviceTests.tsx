import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalModelStatus, VoiceInfo } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";
import { Panel, usePage, useOperation } from "./Panel";
import styles from "./settings.module.css";

export function MediaTest({ camera }: { camera: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const meter = useRef<HTMLMeterElement>(null);
  const cleanup = useRef<(() => void) | undefined>(undefined);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");
  const stop = useCallback(() => {
    cleanup.current?.();
    cleanup.current = undefined;
    setActive(false);
    setMessage("Test stopped.");
  }, []);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && cleanup.current) stop();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      cleanup.current?.();
      cleanup.current = undefined;
    };
  }, [stop]);

  async function start() {
    if (cleanup.current) return;
    let stream: MediaStream | undefined;
    let audio: AudioContext | undefined;
    let frame = 0;
    let closed = false;
    const release = () => {
      closed = true;
      stream?.getTracks().forEach((track) => {
        track.removeEventListener("ended", stop);
        track.stop();
      });
      if (video.current) video.current.srcObject = null;
      if (meter.current) meter.current.value = 0;
      cancelAnimationFrame(frame);
      if (audio && audio.state !== "closed") void audio.close().catch(() => {});
    };
    cleanup.current = release;
    setActive(true);
    setMessage("Waiting for permission…");
    try {
      stream = await navigator.mediaDevices.getUserMedia(
        camera ? { video: true } : { audio: true },
      );
      if (closed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream
        .getTracks()
        .forEach((track) =>
          track.addEventListener("ended", stop, { once: true }),
        );
      if (camera && video.current) {
        video.current.srcObject = stream;
        await video.current.play();
      } else if (!camera) {
        audio = new AudioContext();
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        audio.createMediaStreamSource(stream).connect(analyser);
        await audio.resume();
        const samples = new Uint8Array(analyser.fftSize);
        const measure = () => {
          if (closed || !meter.current) return;
          analyser.getByteTimeDomainData(samples);
          let peak = 0;
          for (const sample of samples)
            peak = Math.max(peak, Math.abs(sample - 128));
          meter.current.value = peak / 128;
          frame = requestAnimationFrame(measure);
        };
        measure();
      }
      if (!closed)
        setMessage(
          camera
            ? "Camera preview is on."
            : "Microphone is on. Speak to check the level.",
        );
    } catch {
      if (closed) return;
      stop();
      setMessage(
        "Could not start the test. Check the device and browser permission, then try again.",
      );
    }
  }
  return (
    <Panel
      title={camera ? "Camera test" : "Microphone test"}
      notice={message}
      actions={[
        {
          label: active
            ? "Stop test"
            : camera
              ? "Start camera"
              : "Start microphone",
          run: active ? stop : start,
        },
      ]}
    >
      <p>
        {camera
          ? "Check that your face is in view."
          : "This test measures sound level on this device."}{" "}
        Leaving this step stops the test.
      </p>
      {camera ? (
        <video
          className={styles.preview}
          aria-label="Local camera preview"
          ref={video}
          muted
          playsInline
        />
      ) : (
        <meter
          className={styles.meter}
          ref={meter}
          min={0}
          max={1}
          value={0}
          aria-label="Microphone level"
        />
      )}
    </Panel>
  );
}

export function Voice() {
  const { speech, preferences } = useServices();
  const { prefs } = usePage();
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [message, setMessage] = useState("");
  const op = useOperation();
  useEffect(() => {
    let live = true;
    function refresh() {
      void speech.voices().then(
        (next) => {
          if (live) setVoices(next);
        },
        () => {
          if (live) setMessage("Could not load English voices.");
        },
      );
    }
    refresh();
    const synth = globalThis.speechSynthesis;
    synth?.addEventListener("voiceschanged", refresh);
    return () => {
      live = false;
      synth?.removeEventListener("voiceschanged", refresh);
      speech.stop();
    };
  }, [speech]);
  const voice =
    prefs.voiceId === null
      ? voices.find((entry) => entry.localService)
      : voices.find((entry) => entry.id === prefs.voiceId);
  const pick = (id: string | null) =>
    op.run(async () => {
      await preferences.update({ voiceId: id });
      setChoosing(false);
      setMessage("");
    }, "Could not save this voice.");
  if (choosing)
    return (
      <Panel
        title="Choose an English voice"
        busy={op.busy}
        notice={op.notice}
        back={{ label: "Back", run: () => setChoosing(false) }}
        actions={[
          { label: "Default local voice", run: () => pick(null) },
          ...voices.map((item) => ({
            id: item.id,
            label:
              item.name +
              " · " +
              item.lang +
              (item.localService ? " · local" : " · online"),
            run: () => pick(item.id),
            disabled: !item.localService && prefs.privacyMode === "private",
          })),
        ]}
      />
    );
  return (
    <Panel
      title="Audio output"
      notice={op.notice || message}
      actions={[
        {
          label: "Choose voice",
          run: () => setChoosing(true),
          disabled: op.busy,
        },
        {
          label: "Speak sample",
          disabled: op.busy,
          run: () =>
            op.run(async () => {
              setMessage("Playing sample…");
              await speech.speak("This is my communication voice.");
              setMessage("Sample finished.");
            }, "Could not play the sample. Check your speakers and selected voice."),
        },
        {
          label: "Check offline voice",
          disabled: op.busy,
          run: () =>
            op.run(async () => {
              if (navigator.onLine) {
                setMessage(
                  "Disconnect networking first, then select Check offline voice again.",
                );
                return;
              }
              if (!voice?.localService) {
                setMessage("Choose an installed local English voice first.");
                return;
              }
              setMessage("Playing the offline test…");
              const played = await speech.verifyOfflineVoice(voice.id);
              const checked = (await speech.voices()).find(
                (item) => item.id === voice.id,
              );
              setMessage(
                played && checked?.offlineVerified && !navigator.onLine
                  ? "Offline playback verified for " + voice.name + "."
                  : "Offline playback could not be verified.",
              );
            }, "Could not test offline playback."),
        },
      ]}
    >
      <p>
        Selected voice ·{" "}
        {voice?.name ?? (prefs.voiceId ? "Unavailable" : "Default local voice")}
      </p>
      <p>
        For the offline check, disconnect Wi-Fi and Ethernet first, then listen
        for the sample.
      </p>
    </Panel>
  );
}

const modelLabels: Record<LocalModelStatus, string> = {
  unknown: "Readiness has not been checked.",
  available: "Ready on this device.",
  downloadable: "Available to download.",
  downloading: "Preparing the on-device model…",
  unavailable:
    "On-device AI isn't available in this browser. Saved communication still works.",
  error: "Preparation failed. You can try again.",
};

export function Model() {
  const { ai } = useServices();
  const [status, setStatus] = useState(ai.status);
  const [progress, setProgress] = useState<number>();
  const op = useOperation();
  useEffect(() => ai.onStatusChange(setStatus), [ai]);
  return (
    <Panel
      title="On-device AI"
      notice={op.notice || modelLabels[op.busy ? "downloading" : status]}
      actions={[
        {
          label: "Prepare on-device AI",
          disabled: op.busy || status === "downloading",
          run: () =>
            op.run(async () => {
              setProgress(undefined);
              setStatus(await ai.initializeLocalModel(setProgress));
            }, "Could not prepare the model. Check your connection and browser, then try again."),
        },
      ]}
    >
      <p>
        Prepare Chrome’s built-in Gemini Nano to generate suggestions on this
        device.
      </p>
      <progress
        className={styles.meter}
        aria-label="Model preparation progress"
        max={1}
        value={
          op.busy || status === "downloading"
            ? progress
            : status === "available"
              ? 1
              : 0
        }
      />
    </Panel>
  );
}
