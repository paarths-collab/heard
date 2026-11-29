import { useEffect, useRef, useState } from "react";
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
  | { kind: "setup"; message: string };

const FEEDBACK_MS = 4000;

/**
 * Push-to-talk page navigation for helpers: "open settings", "change privacy".
 * Speech is recognised on this device only, it only moves between pages, and
 * it never speaks for the person or raises help.
 */
export function VoiceCommand() {
  const navigate = useNavigate();
  const services = useServices();
  const [state, setState] = useState<State>({ kind: "idle" });
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => {
    if (state.kind !== "done" && state.kind !== "setup") return;
    const timer = setTimeout(() => setState({ kind: "idle" }), state.kind === "setup" ? FEEDBACK_MS * 2 : FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => () => recognition.current?.abort(), []);

  async function start() {
    if (state.kind === "listening") {
      recognition.current?.stop();
      return;
    }
    const conversation = listeningSessionFor(services);
    const ctor = recognitionConstructor();
    setState({ kind: "checking" });
    const status = await localSpeechStatus(ctor);
    if (!ctor || status === "unsupported") {
      setState({ kind: "setup", message: "This browser can't recognise speech on the device. Use the menu instead." });
      return;
    }
    if (status !== "available") {
      setState({
        kind: "setup",
        message: "Voice commands run on this device. Set up on-device speech once in Settings, Microphone.",
      });
      return;
    }
    // Only an automatic session that is capturing would hear the command as a
    // family question; pause just that. A one-question (manual) capture, or the
    // microphone-off writing state, keeps its mode, question and deadline.
    const before = conversation.getState();
    const wasListening = conversation.active && before.mode === "auto" && before.status !== "writing";
    if (wasListening) conversation.stop();
    const listener = new ctor();
    listener.lang = "en-US";
    listener.processLocally = true;
    listener.continuous = false;
    listener.interimResults = true;
    let heard = "";
    let failed = "";
    listener.onresult = ({ results }) => {
      heard = Array.from({ length: results.length }, (_, i) => results[i]![0].transcript).join(" ").trim();
      setState({ kind: "listening", heard });
    };
    listener.onerror = ({ error }) => {
      if (error !== "no-speech" && error !== "aborted") failed = error;
    };
    listener.onend = () => {
      recognition.current = null;
      const target = matchVoiceCommand(heard);
      // Resume the paused conversation unless the command was to stop or restart it.
      if (wasListening && target?.to !== "stop-listening" && target?.to !== "start-listening")
        void conversation.start("auto");
      if (failed === "not-allowed") {
        setState({ kind: "done", ok: false, message: "Allow the microphone to use voice commands." });
        return;
      }
      if (!target) {
        setState({
          kind: "done",
          ok: false,
          message: heard
            ? `Heard “${heard}”, but that's not a command I know. Try: ${VOICE_EXAMPLES.join(", ")}.`
            : `Didn't hear anything. Try: ${VOICE_EXAMPLES.join(", ")}.`,
        });
        return;
      }
      if (target.to === "stop-listening") {
        conversation.stop();
        setState({ kind: "done", ok: true, message: `Heard “${heard}”. Listening is off.` });
        return;
      }
      if (target.to === "start-listening") {
        // A fresh, explicit spoken request: open the conversation and start capture.
        navigate("/?panel=conversation");
        if (!conversation.active) void conversation.start("auto");
        setState({ kind: "done", ok: true, message: `Heard “${heard}”. Listening for your family.` });
        return;
      }
      setState({ kind: "done", ok: true, message: `Heard “${heard}”. Opening ${target.label}.` });
      if (target.to === "back") navigate(-1);
      else navigate(target.to);
    };
    recognition.current = listener;
    setState({ kind: "listening", heard: "" });
    try {
      listener.start();
    } catch {
      recognition.current = null;
      if (wasListening) void conversation.start("auto");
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
        aria-label={listening ? "Stop voice command" : "Voice command"}
        title="Say where to go, for example “open settings”"
        onClick={() => void start()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
        </svg>
        <span>{listening ? "Listening" : "Voice"}</span>
      </button>
      <p className={styles.feedback} role="status" aria-live="polite" data-visible={!!message} data-ok={state.kind === "done" ? state.ok : undefined}>
        {message}
        {state.kind === "setup" && state.message.includes("Microphone") && (
          <button type="button" className={styles.link} onClick={() => navigate("/settings?section=Microphone")}>
            Open Microphone settings
          </button>
        )}
      </p>
    </div>
  );
}
