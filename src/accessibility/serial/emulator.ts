import {
  AVRIOPort,
  AVRTimer,
  AVRUSART,
  CPU,
  PinState,
  avrInstruction,
  portBConfig,
  portDConfig,
  timer0Config,
  usart0Config,
} from "avr8js";

/** ATmega328P clock on the Arduino Uno. */
export const CLOCK_HZ = 16_000_000;
/** Pins on the switch box (firmware/heard-switch). */
export const PINS = { select: 2, next: 3, help: 4 } as const;
export type SwitchButton = keyof typeof PINS;
/** A tap is held at least this long in chip time, like a real finger press, so it passes debounce. */
export const MIN_PRESS_MS = 60;

/** Parse Intel HEX (the Arduino build output) into flash bytes. */
export function parseIntelHex(hex: string, size = 0x8000): Uint8Array {
  const flash = new Uint8Array(size);
  let base = 0;
  for (const raw of hex.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith(":")) continue;
    const count = parseInt(line.slice(1, 3), 16);
    const address = parseInt(line.slice(3, 7), 16);
    const type = parseInt(line.slice(7, 9), 16);
    if (type === 0x00) {
      for (let i = 0; i < count; i++) {
        const at = base + address + i;
        if (at < size) flash[at] = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
      }
    } else if (type === 0x02) base = parseInt(line.slice(9, 13), 16) << 4;
    else if (type === 0x04) base = parseInt(line.slice(9, 13), 16) << 16;
    else if (type === 0x01) break;
  }
  return flash;
}

/**
 * An emulated Arduino Uno running the switch-box firmware, cycle by cycle,
 * with avr8js (MIT). Buttons drive pins 2 to 4 like real buttons wired to
 * ground; serial output and the pin 13 LED are reported back.
 */
export class SwitchBoxEmulator {
  private readonly cpu: CPU;
  private readonly portD: AVRIOPort;
  private readonly portB: AVRIOPort;
  private readonly pressed = new Map<SwitchButton, number>();
  // Kept as fields: peripherals work by hooking the CPU, and an unused
  // `new AVRTimer(...)` can be dropped by the production minifier.
  private readonly timer: AVRTimer;
  private readonly usart: AVRUSART;

  constructor(
    hex: string,
    private readonly onSerial: (text: string) => void,
    private readonly onLed: (on: boolean) => void = () => {},
    /** Shortest press in chip time; 0 passes presses through unchanged (tests the firmware's own debounce). */
    private readonly minPressMs = MIN_PRESS_MS,
  ) {
    const flash = parseIntelHex(hex);
    this.cpu = new CPU(new Uint16Array(flash.buffer));
    this.timer = new AVRTimer(this.cpu, timer0Config); // millis() and delay()
    this.usart = new AVRUSART(this.cpu, usart0Config, CLOCK_HZ);
    this.usart.onByteTransmit = (byte) => this.onSerial(String.fromCharCode(byte));
    this.portD = new AVRIOPort(this.cpu, portDConfig);
    this.portB = new AVRIOPort(this.cpu, portBConfig);
    let led = false;
    this.portB.addListener(() => {
      const on = this.portB.pinState(5) === PinState.High;
      if (on !== led) this.onLed((led = on));
    });
    // Buttons idle high through the pull-ups.
    for (const pin of Object.values(PINS)) this.portD.setPin(pin, true);
  }

  /** Press or release a button: a pressed button pulls its pin to ground. */
  setButton(button: SwitchButton, down: boolean) {
    if (down) {
      if (!this.pressed.has(button)) this.pressed.set(button, this.elapsedMs);
    } else {
      const since = this.pressed.get(button);
      if (since === undefined) return;
      // A screen tap can end before the chip has run long enough to see it.
      const held = this.elapsedMs - since;
      if (held < this.minPressMs) this.run(this.minPressMs - held);
      this.pressed.delete(button);
    }
    this.portD.setPin(PINS[button], !down);
  }

  isPressed(button: SwitchButton) {
    return this.pressed.has(button);
  }

  /** Run the chip for `ms` of emulated time. */
  run(ms: number) {
    const until = this.cpu.cycles + Math.round((CLOCK_HZ / 1000) * ms);
    while (this.cpu.cycles < until) {
      avrInstruction(this.cpu);
      this.cpu.tick();
    }
  }

  /** Emulated time since power on, in milliseconds. */
  get elapsedMs() {
    return this.cpu.cycles / (CLOCK_HZ / 1000);
  }
}
