import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { SwitchBoxEmulator, type SwitchButton } from "../../../accessibility/serial/emulator";
import { SwitchLineParser, type SwitchEvent } from "../../../accessibility/serial/protocol";
import { switchHub } from "../../../accessibility/serial/switchHub";
import {
  connectArduinoSwitch,
  disconnectArduinoSwitch,
  webSerialAvailable,
} from "../../../accessibility/serial/webSerial";
import { LabExit } from "../../components/LabExit";
import { usePhrasePlayback } from "../../layout/phrasePlayback";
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
  { id: "select", label: "SELECT", hint: "Pin 2 · picks the highlighted tile" },
  { id: "next", label: "NEXT", hint: "Pin 3 · moves the highlight" },
  { id: "help", label: "HELP", hint: "Pin 4 · hold 1 second" },
];

/**
 * Runs the real switch-box firmware (public/firmware/heard-switch.hex) on an
 * emulated ATmega328P, wired to Heard exactly like a physical board would be.
 */
export default function HardwareLab() {
  const navigate = useNavigate();
  const playback = usePhrasePlayback();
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
        const hex = await (await fetch(FIRMWARE_URL)).text();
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

  // The demo board scans by itself; switch events from either board drive it.
  const highlightRef = useRef(0);
  useEffect(() => {
    highlightRef.current = highlight;
  }, [highlight]);
  useEffect(() => {
    const timer = setInterval(() => setHighlight((i) => (i + 1) % DEMO_TILES.length), SCAN_MS);
    // The box drives this demo board only; the person's own switch (Space)
    // still scans the page, so it can always reach "Back to settings".
    const release = switchHub.capture();
    const off = switchHub.onEvent((event: SwitchEvent) => {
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
            The real Heard switch-box firmware, running on an emulated Arduino Uno (ATmega328P at 16 MHz)
            and connected to Heard the same way a physical board is over USB.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            onClick={() => void (realBoard ? disconnectArduinoSwitch() : connectArduinoSwitch())}
            disabled={!realBoard && !webSerialAvailable()}
          >
            {realBoard ? "Disconnect real Arduino" : "Connect real Arduino"}
          </button>
          <LabExit
            id="hardware-lab"
            section="Hardware Lab"
            label="Back to settings"
            onExit={() => navigate("/settings?section=Arduino+switch")}
          />
        </div>
      </header>

      <div className={styles.grid}>
        <div className={styles.boardColumn}>
          <figure className={styles.board} aria-label="Emulated Arduino Uno switch box">
            <div className={styles.usb} aria-hidden="true">USB</div>
            <div className={styles.chip} aria-hidden="true">ATmega328P</div>
            <div className={styles.ledRow}>
              <span className={styles.led} data-on={led} aria-hidden="true" />
              <span>Pin 13 LED {led ? "on" : "off"}</span>
            </div>
            <figcaption>
              {state === "loading" && "Loading firmware…"}
              {state === "error" && "Could not load the firmware file."}
              {state === "running" && `Running heard-switch.hex · ${speed ? `${speed}% of real speed` : "starting"}`}
            </figcaption>
          </figure>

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
          <p className={styles.note}>
            Press and hold like a real button. HELP must be held for one second, exactly as the firmware
            requires.
          </p>
        </div>

        <div className={styles.sideColumn}>
          <section className={styles.panel} aria-labelledby="link-title">
            <h2 id="link-title">Connection to Heard</h2>
            <p role="status">{switchStatusText(status)}</p>
            <p className={styles.muted}>Last message: {status.last ?? "none yet"}</p>
          </section>

          <section className={styles.panel} aria-labelledby="demo-title">
            <h2 id="demo-title">Heard, driven by the switch</h2>
            <div className={styles.tiles}>
              {DEMO_TILES.map((text, index) => (
                <div key={text} className={styles.tile} data-active={index === highlight}>
                  {text}
                </div>
              ))}
            </div>
            <p role="status" className={styles.chosen}>
              {chosen ? `Selected and spoken: ${chosen}` : "Press SELECT when the tile you want is highlighted."}
            </p>
          </section>

          <section className={styles.panel} aria-labelledby="monitor-title">
            <h2 id="monitor-title">Serial monitor (9600 baud)</h2>
            <ol className={styles.monitor} aria-live="polite">
              {log.length === 0 && <li className={styles.muted}>Waiting for the board…</li>}
              {log.map((line) => (
                <li key={line.id}>
                  <time>{(line.at / 1000).toFixed(2)} s</time> {line.text}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </section>
  );
}
