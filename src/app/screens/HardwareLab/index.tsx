import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { SwitchBoxEmulator, type SwitchButton } from "../../../accessibility/serial/emulator";
import { SwitchLineParser } from "../../../accessibility/serial/protocol";
import { switchHub } from "../../../accessibility/serial/switchHub";
import {
  connectArduinoSwitch,
  disconnectArduinoSwitch,
  webSerialAvailable,
} from "../../../accessibility/serial/webSerial";
import { LabExit } from "../../components/LabExit";
import { usePhrasePlayback, usePlaybackDisplay } from "../../layout/phrasePlayback";
import { switchStatusText, useSwitchStatus } from "../Settings/ArduinoSwitch";
import styles from "./hardwareLab.module.css";

const FIRMWARE_URL = "/firmware/heard-switch.hex";
const DEMO_TILES = ["Yes, please.", "No, thank you.", "Water, please.", "One moment, please."];
const SCAN_MS = 1500;
const MAX_LOG = 12;
const TICK_MS = 16;

interface LogLine {
  id: number;
  at: number;
  text: string;
}

const buttons: { id: SwitchButton; label: string; hint: string }[] = [
  { id: "select", label: "SELECT", hint: "Speak the highlighted reply" },
  { id: "next", label: "NEXT", hint: "Move the highlight" },
  { id: "help", label: "HELP", hint: "Hold for one second" },
];

/**
 * Runs the real switch-box firmware (public/firmware/heard-switch.hex) on an
 * emulated ATmega328P, wired to Heard exactly like a physical board would be.
 */
export default function HardwareLab() {
  const navigate = useNavigate();
  const playback = usePhrasePlayback();
  const speech = usePlaybackDisplay();
  const status = useSwitchStatus();
  const board = useRef<SwitchBoxEmulator | null>(null);
  const [state, setState] = useState<"loading" | "running" | "error">("loading");
  const [led, setLed] = useState(false);
  const [down, setDown] = useState<Partial<Record<SwitchButton, boolean>>>({});
  const [log, setLog] = useState<LogLine[]>([]);
  const [speed, setSpeed] = useState(0);
  const [highlight, setHighlight] = useState(0);
  const [chosen, setChosen] = useState("");
  const nextId = useRef(0);

  // Boot the emulated board and run it in step with the clock.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const parser = new SwitchLineParser();
    const record = (text: string, at: number) =>
      setLog((lines) => [{ id: nextId.current++, at, text }, ...lines].slice(0, MAX_LOG));
    void (async () => {
      try {
        const response = await fetch(FIRMWARE_URL);
        if (!response.ok) throw new Error("Firmware could not be loaded.");
        const hex = await response.text();
        if (stopped) return;
        let pending = "";
        const emulator = new SwitchBoxEmulator(
          hex,
          (char) => {
            pending += char;
            if (char !== "\n") return;
            const line = pending.trim();
            pending = "";
            if (line) record(line, emulator.elapsedMs);
            for (const event of parser.push(`${line}\n`)) switchHub.emit("emulator", event);
          },
          setLed,
        );
        board.current = emulator;
        setState("running");
        let last = performance.now();
        let sample = { real: 0, emulated: 0 };
        // A timer, not animation frames: browsers keep timers running (at least
        // once a second) in background tabs, so the chip stays in real time.
        const tick = () => {
          if (stopped) return;
          const now = performance.now();
          const elapsed = now - last;
          last = now;
          const before = emulator.elapsedMs;
          // Catch up after slow ticks, but never freeze the page on a long pause.
          emulator.run(Math.min(1000, elapsed));
          sample = { real: sample.real + elapsed, emulated: sample.emulated + emulator.elapsedMs - before };
          if (sample.real > 1000) {
            setSpeed(Math.round((sample.emulated / sample.real) * 100));
            sample = { real: 0, emulated: 0 };
          }
        };
        timer = setInterval(tick, TICK_MS);
      } catch {
        if (!stopped) setState("error");
      }
    })();
    return () => {
      stopped = true;
      clearInterval(timer);
      board.current = null;
      if (switchHub.getStatus().source === "emulator") switchHub.setStatus({ source: null, ready: false });
    };
  }, []);

  useEffect(() => {
    const releaseButtons = () => {
      for (const { id } of buttons) board.current?.setButton(id, false);
      setDown({});
    };
    const onVisibility = () => {
      if (document.hidden) releaseButtons();
    };
    window.addEventListener("blur", releaseButtons);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", releaseButtons);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // The demo board scans by itself and receives events from its own emulator.
  const highlightRef = useRef(0);
  useEffect(() => {
    highlightRef.current = highlight;
  }, [highlight]);
  useEffect(() => {
    const timer = setInterval(() => setHighlight((i) => (i + 1) % DEMO_TILES.length), SCAN_MS);
    // The emulated box drives the demo. Physical switches keep page navigation.
    const release = switchHub.capture();
    const off = switchHub.onEvent((event, source) => {
      if (source !== "emulator") return;
      if (event === "NEXT") setHighlight((i) => (i + 1) % DEMO_TILES.length);
      if (event === "SELECT") {
        const text = DEMO_TILES[highlightRef.current]!;
        setChosen(text);
        playback.select(text);
      }
    });
    return () => {
      clearInterval(timer);
      release();
      off();
    };
  }, [playback]);

  function press(button: SwitchButton, isDown: boolean) {
    board.current?.setButton(button, isDown);
    setDown((current) => ({ ...current, [button]: isDown }));
  }
  const pointer = (button: SwitchButton) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button > 0 || event.isPrimary === false) return;
      try {
        // Keep receiving the release even if the pointer slides off the button.
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Capture is a nicety; the press still counts without it.
      }
      press(button, true);
    },
    onPointerUp: () => press(button, false),
    onPointerCancel: () => press(button, false),
    onLostPointerCapture: () => press(button, false),
    onPointerLeave: (event: PointerEvent<HTMLButtonElement>) => {
      if (!event.currentTarget.hasPointerCapture?.(event.pointerId))
        press(button, false);
    },
    onBlur: () => press(button, false),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if ((event.key === " " || event.key === "Enter") && !event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        press(button, true);
      }
    },
    onKeyUp: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " " || event.key === "Enter") {
        event.stopPropagation();
        press(button, false);
      }
    },
  });

  const realBoard = status.source === "arduino";
  return (
    <section className={styles.lab} aria-labelledby="hardware-lab-title">
      <header className={styles.header}>
        <div>
          <h1 id="hardware-lab-title">Hardware Lab</h1>
          <p>
            Try the Heard switch here without an Arduino board or USB cable. Your browser runs the same firmware
            that powers the USB switch, using an emulated Arduino Uno.
          </p>
          <p className={styles.note}>
            The emulator works offline once Heard’s offline files are ready.
          </p>
        </div>
        <LabExit
          id="hardware-lab"
          section="Hardware Lab"
          label="Back to settings"
          onExit={() => navigate("/settings?section=Arduino+switch")}
        />
      </header>

      <section className={styles.demo} aria-labelledby="demo-title">
        <h2 id="demo-title">Try the simulated switch</h2>
        <p>
          The highlight moves through the replies. Press NEXT to move it yourself,
          then SELECT to speak the highlighted reply.
        </p>
        <p className={styles.firmwareState} role={state === "error" ? "alert" : "status"}>
          {state === "loading" && "Loading firmware…"}
          {state === "error" && "Could not load the firmware file. Open the lab online to try again."}
          {state === "running" && "Firmware running on this device"}
        </p>
        <div className={styles.demoGrid}>
          <div className={styles.buttons}>
            {buttons.map((button) => (
              <button
                key={button.id}
                type="button"
                className={styles.switch}
                data-kind={button.id}
                data-down={!!down[button.id]}
                aria-pressed={!!down[button.id]}
                disabled={state !== "running"}
                {...pointer(button.id)}
              >
                <span className={styles.cap} aria-hidden="true" />
                <strong>{button.label}</strong>
                <small>{button.hint}</small>
              </button>
            ))}
          </div>
          <div
            className={styles.tiles}
            role="group"
            aria-label="Sample replies"
          >
            {DEMO_TILES.map((text, index) => (
              <div
                key={text}
                className={styles.tile}
                data-active={index === highlight}
                aria-current={index === highlight || undefined}
              >
                {text}
              </div>
            ))}
          </div>
        </div>
        <p role="status" className={styles.chosen}>
          {chosen ? `Selected: ${chosen}` : "Choose a reply with SELECT."}
        </p>
        {chosen && speech.text === chosen && speech.error && (
          <p role="alert">{speech.error}</p>
        )}
        <p className={styles.note}>
          Holding HELP for one second activates Heard’s help alert and can notify
          paired family members.
        </p>
      </section>

      <div className={styles.grid}>
        <section className={styles.panel} aria-labelledby="monitor-title">
          <h2 id="monitor-title">Firmware messages</h2>
          <p className={styles.note}>Serial output from the emulator at 9600 baud.</p>
          <p className={styles.boardStatus}>
            <span className={styles.ledRow}>
              <span className={styles.led} data-on={led} aria-hidden="true" />
              Pin 13 LED {led ? "on" : "off"}
            </span>
            {speed > 0 && <span>{speed}% of real speed</span>}
          </p>
          <ol className={styles.monitor}>
            {log.length === 0 && <li className={styles.muted}>Waiting for the board…</li>}
            {log.map((line) => (
              <li key={line.id}>
                <time>{(line.at / 1000).toFixed(2)} s</time> {line.text}
              </li>
            ))}
          </ol>
        </section>
        <section className={styles.panel} aria-labelledby="usb-title">
          <h2 id="usb-title">Physical Arduino</h2>
          <p>Connect a USB switch to use it for switch scanning across Heard.</p>
          <figure className={styles.wiring}>
            <img
              src="/firmware/wiring.svg"
              width={1060}
              height={720}
              alt="Wiring: green SELECT button to pin 2, blue NEXT button to pin 3, red HELP button to pin 4. Each button's other leg goes to GND. No resistors are needed."
            />
            <figcaption>How the switch box is wired. Only the green button is required.</figcaption>
          </figure>
          <p role="status">
            {realBoard || status.error ? switchStatusText(status) : "No physical Arduino connected."}
          </p>
          {webSerialAvailable() ? (
            <button
              className={styles.connect}
              type="button"
              onClick={() => void (realBoard ? disconnectArduinoSwitch() : connectArduinoSwitch())}
            >
              {realBoard ? "Disconnect real Arduino" : "Connect real Arduino"}
            </button>
          ) : (
            <p className={styles.note}>Use desktop Chrome to connect a USB switch.</p>
          )}
        </section>
      </div>
    </section>
  );
}
