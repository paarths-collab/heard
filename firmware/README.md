# Heard switch box

A small Arduino box with big buttons. It lets someone use Heard with one, two or three switches instead of a screen or keyboard.

The firmware is in `heard-switch/heard-switch.ino`. The compiled file is `public/firmware/heard-switch.hex`. Licence: GPL-3.0-or-later.

## Start with the browser demo

Open **[Hardware Lab](https://communication-assistant-c59b8.web.app/hardware-lab)**. It runs the shipped Uno firmware using an AVR emulator. Try NEXT, SELECT and a one-second HELP hold; watch the firmware messages. Judges need no board, cable or driver.

```mermaid
flowchart LR
    B[SELECT / NEXT / HELP buttons] --> U[Uno firmware]
    U --> S[USB serial events]
    S --> H[Heard selection and help controls]
```

In Hardware Lab, virtual buttons and emulated serial replace the physical board and USB connection. Physical assembly and upload remain unverified.

## What the switch box looks like

![Illustrated switch box: green SELECT, blue NEXT and red HELP connected to an Uno](../demo-video/heard-switch-box-illustration.png)

*AI-generated presentation illustration, not a photograph of an assembled prototype. Small board markings are illustrative. Use the pin table and exact diagram below for assembly.*

## Parts

| Part | Approx. price |
| --- | --- |
| Arduino Uno or Uno clone (ATmega328P) | $5 to $10 |
| Arcade push buttons, 30 mm or larger (green, blue, red) | $1 to $3 each |
| Jumper wires or hook-up wire | $2 to $5 |
| USB cable for the Uno (usually USB-B) | $2 to $4 |
| Optional: project box, 3.5 mm jacks for adapted switches | $5 to $10 |

You only need the green button to start. Blue and red are optional.

## Wiring

![Wiring diagram: Arduino Uno with a green SELECT button on pin 2, a blue NEXT button on pin 3 and a red HELP button on pin 4; each button's other leg joins a shared wire to GND](../public/firmware/wiring.svg)

Use each momentary switch’s two contact terminals (COM and normally open, if labelled). Connect one to the digital pin and the other to GND; do not use optional lamp terminals. No resistors are needed: the firmware turns on the Uno's internal pull-up resistors.

| Button | Colour | Uno pin | Other leg |
| --- | --- | --- | --- |
| SELECT | Green | 2 | GND |
| NEXT | Blue | 3 | GND |
| HELP | Red | 4 | GND |
| Feedback LED | Built in | 13 | (on the board) |

The built-in LED blinks once for each event and three times for HELP.

## Flash the firmware

Arduino IDE: open `firmware/heard-switch/heard-switch.ino`, choose board **Arduino Uno**, choose the port, then click **Upload**.

arduino-cli:

```bash
arduino-cli core install arduino:avr@1.8.8
arduino-cli board list
HEARD_SERIAL_PORT=/dev/cu.usbmodem12301 # replace with your board's port
arduino-cli compile --upload --verify --port "$HEARD_SERIAL_PORT" --fqbn arduino:avr:uno firmware/heard-switch
```

Use the port shown by `arduino-cli board list`. The `compile --upload` command
builds the sketch and uploads it to the board.

To rebuild `public/firmware/heard-switch.hex`, run:

```bash
firmware/build.sh
```

The macOS AVR compiler in `arduino:avr` 1.8.8 is Intel-only. On Apple Silicon without Rosetta, the script compiles inside a Linux Docker container instead, so Docker must be running.

## Protocol

USB serial, 9600 baud. Each message is one ASCII line ending in a newline (the board sends `\r\n`; the app strips `\r`).

| Line | When |
| --- | --- |
| `HELLO HEARD 1` | Once at boot. `1` is the protocol version. |
| `SELECT` | Green button pressed. Once per press. Holding does not repeat. |
| `NEXT` | Blue button pressed. Once per press. Holding does not repeat. |
| `HELP` | Red button held for 1 second. Once per hold. Release before it can fire again. |
| `PING` | Every 5 seconds, so the app knows the box is still connected. |

Every button must be stable for 30 ms before it counts. This filters out contact bounce.

## Connect in Heard

1. Plug the box into the computer with USB.
2. Open Heard in Chrome or Edge (Web Serial is needed).
3. Go to **Settings → Access → Arduino switch → Connect** and pick the board's port.
4. Choose **Switch scanning** as the access method.

## Try it without hardware

The Hardware Lab page (`/hardware-lab`) runs the same `.hex` file in an emulator in the browser. You can press the virtual buttons and watch the serial lines.

You can also open the circuit at [wokwi.com](https://wokwi.com): create a new Arduino Uno project, then paste `heard-switch/diagram.json` and `heard-switch/heard-switch.ino`.
