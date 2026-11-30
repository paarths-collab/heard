import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  localSpeechStatus,
  recognitionConstructor,
  type Recognition,
} from "../../listening/audio";
import { listeningSessionFor } from "../../listening";
import { useServices } from "../services/ServicesProvider";
import { matchVoiceCommand, VOICE_EXAMPLES } from "./commands";
import styles from "./voice.module.css";

type State =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "listening"; heard: string }
  | { kind: "done"; message: string; ok: boolean }
  | { kind: "setup"; message: string; canPrepare: boolean };

const FEEDBACK_MS = 4000;

type VoiceRequest = {
  listener?: Recognition;
  resume?: () => void;
};

/**
 * Push-to-talk page navigation for helpers: "open settings", "change privacy".
 * Speech is recognised on this device only, it only moves between pages, and
 * it never speaks for the person or raises help.
 */
export function VoiceCommand() {
  const navigate = useNavigate();
  const services = useServices();
  const [state, setState] = useState<State>({ kind: "idle" });
  const request = useRef<VoiceRequest | null>(null);

  useEffect(() => {
    if (state.kind !== "done" && state.kind !== "setup") return;
    const timer = setTimeout(() => setState({ kind: "idle" }), state.kind === "setup" ? FEEDBACK_MS * 2 : FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [state]);
  useLayoutEffect(() => () => {
    const active = request.current;
    request.current = null;
    active?.listener?.abort();
    active?.resume?.();
  }, []);

  async function start() {
    if (request.current) {
      request.current.listener?.stop();
      return;
    }
    const command: VoiceRequest = {};
    request.current = command;
    const conversation = listeningSessionFor(services);
    const ctor = recognitionConstructor();
    setState({ kind: "checking" });
    const status = await localSpeechStatus(ctor);
    if (request.current !== command) return;
    if (!ctor || status === "unsupported") {
      request.current = null;
      setState({ kind: "setup", canPrepare: false, message: "This browser can't recognise speech on the device. Use the menu instead. Voice navigation never sends audio to the cloud." });
      return;
    }
    if (status !== "available") {
      request.current = null;
      setState({
        kind: "setup",
        canPrepare: status !== "unavailable",
        message: status === "downloadable"
          ? "Voice commands run on this device. Download English speech once in Microphone setup."
          : status === "downloading"
            ? "English speech is downloading. Open Microphone setup to check when it is ready."
            : status === "unavailable"
              ? "On-device English speech is unavailable in this browser. Use the menu instead. Cloud audio does not enable voice navigation."
              : "Could not check on-device speech. Open Microphone setup to check again. No microphone was started.",
      });
      return;
    }
    // Pause capture while retaining the question, mode and original deadline.
    let listener: Recognition;
    try {
      listener = new ctor();
    } catch {
      request.current = null;
      setState({ kind: "done", ok: false, message: "Could not start listening. Try again." });
      return;
    }
    if (conversation.active && conversation.getState().status !== "writing")
      command.resume = conversation.pauseForCommand();
    listener.lang = "en-US";
    listener.processLocally = true;
    listener.continuous = false;
    listener.interimResults = true;
    let confirmed = "";
    let failed = "";
    listener.onresult = ({ results }) => {
      if (request.current !== command) return;
      const parts = Array.from({ length: results.length }, (_, i) => results[i]!);
      const heard = parts.map((part) => part[0].transcript).join(" ").trim();
      confirmed = parts.filter((part) => part.isFinal).map((part) => part[0].transcript).join(" ").trim();
      setState({ kind: "listening", heard });
    };
    listener.onerror = ({ error }) => {
      failed = error;
    };
    listener.onend = () => {
      if (request.current !== command) return;
      request.current = null;
      const target = failed ? null : matchVoiceCommand(confirmed);
      if (target?.to === "stop-listening") {
        conversation.stop();
        setState({ kind: "done", ok: true, message: `Heard “${confirmed}”. Listening is off.` });
        return;
      }
      command.resume?.();
      if (failed === "not-allowed") {
        setState({ kind: "done", ok: false, message: "Allow the microphone to use voice commands." });
        return;
      }
      if (failed && failed !== "no-speech" && failed !== "aborted") {
        setState({
          kind: "done", ok: false,
          message: failed === "audio-capture"
            ? "The microphone is unavailable or busy. Check it in Microphone setup and try again."
            : failed === "language-not-supported"
              ? "On-device English speech is not ready. Open Microphone setup to check the language download."
              : "On-device voice recognition failed. Try again or use the menu. No cloud recognition was used.",
        });
        return;
      }
      if (!target) {
        setState({
          kind: "done",
          ok: false,
          message: confirmed
            ? `Heard “${confirmed}”, but that's not a command I know. Try: ${VOICE_EXAMPLES.join(", ")}.`
            : `Didn't hear anything. Try: ${VOICE_EXAMPLES.join(", ")}.`,
        });
        return;
      }
      if (target.to === "start-listening") {
        // A fresh, explicit spoken request: open the conversation and start capture.
        navigate("/?panel=conversation");
        if (conversation.getState().status === "writing") void conversation.toggle();
        else if (!conversation.active) void conversation.start("auto");
        setState({ kind: "done", ok: true, message: `Heard “${confirmed}”. Starting the conversation.` });
        return;
      }
      setState({ kind: "done", ok: true, message: `Heard “${confirmed}”. Opening ${target.label}.` });
      if (target.to === "back") navigate(-1);
      else navigate(target.to);
    };
    command.listener = listener;
    setState({ kind: "listening", heard: "" });
    try {
      listener.start();
    } catch {
      request.current = null;
      command.resume?.();
      setState({ kind: "done", ok: false, message: "Could not start listening. Try again." });
    }
  }

  const listening = state.kind === "listening";
  const message =
    state.kind === "listening"
      ? state.heard
        ? `“${state.heard}”`
        : `Listening… say “${VOICE_EXAMPLES[0]}” or “${VOICE_EXAMPLES[1]}”`
      : state.kind === "checking"
        ? "Getting ready…"
        : state.kind === "done" || state.kind === "setup"
          ? state.message
          : "";
  return (
    <div className={styles.voice}>
      <button
        type="button"
        className={styles.button}
        data-listening={listening}
        aria-pressed={listening}
        disabled={state.kind === "checking"}
        aria-label={listening ? "Stop voice command" : "Voice command"}
        title="Helper voice navigation, on-device only. Say “open settings”."
        onClick={() => void start()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
        </svg>
        <span>{listening ? "Listening" : "Voice"}</span>
      </button>
      <p className={styles.feedback} role="status" aria-live="polite" data-visible={!!message} data-ok={state.kind === "done" ? state.ok : undefined}>
        {message}
        {state.kind === "setup" && state.canPrepare && (
          <button type="button" className={styles.link} onClick={() => navigate("/?panel=microphone-setup")}>
            Open Microphone setup
          </button>
        )}
      </p>
    </div>
  );
}
