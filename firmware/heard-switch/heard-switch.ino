// SPDX-License-Identifier: GPL-3.0-or-later
//
// Heard switch box firmware for Arduino Uno (ATmega328P, 16 MHz).
//
// Turns up to three accessibility buttons into simple text lines sent over
// USB serial at 9600 baud. The Heard web app reads them through Web Serial,
// and the Hardware Lab page runs this same .hex inside an emulator.
//
// Wiring: every button goes from its pin to GND. Pins use INPUT_PULLUP, so a
// pressed button reads LOW.
//
//   Pin 2  SELECT (green)  -> "SELECT" once per press
//   Pin 3  NEXT   (blue)   -> "NEXT"   once per press
//   Pin 4  HELP   (red)    -> "HELP"   after a 1000 ms continuous hold
//   Pin 13 built-in LED    -> short blink on each event, 3 blinks for HELP
//
// Other lines: "HELLO HEARD 1" at boot, "PING" every 5 seconds.
// Only plain Arduino core features are used: no libraries, no EEPROM.

const uint8_t PIN_SELECT = 2;
const uint8_t PIN_NEXT = 3;
const uint8_t PIN_HELP = 4;
const uint8_t PIN_LED = LED_BUILTIN;  // Pin 13 on the Uno.

const unsigned long DEBOUNCE_MS = 30;     // Input must be stable this long.
const unsigned long HELP_HOLD_MS = 1000;  // Hold time before HELP fires.
const unsigned long PING_MS = 5000;       // Heartbeat interval.
const unsigned long BLINK_MS = 80;        // LED on time and off gap.

// Debounced state for one button.
struct Button {
  uint8_t pin;
  bool rawPressed;            // Last raw reading.
  bool stablePressed;         // Debounced state.
  unsigned long rawChangedAt; // When the raw reading last changed.
  unsigned long pressedAt;    // When the debounced press began.
  bool fired;                 // HELP already sent for this hold.
};

Button selectBtn = {PIN_SELECT, false, false, 0, 0, false};
Button nextBtn = {PIN_NEXT, false, false, 0, 0, false};
Button helpBtn = {PIN_HELP, false, false, 0, 0, false};

unsigned long lastPingAt = 0;

// Non-blocking LED feedback, so blinking never delays button reading.
uint8_t blinksLeft = 0;          // Blinks still to show (including current).
bool ledOn = false;
unsigned long ledPhaseAt = 0;

void startBlink(uint8_t count) {
  blinksLeft = count;
  ledOn = true;
  ledPhaseAt = millis();
  digitalWrite(PIN_LED, HIGH);
}

void updateLed(unsigned long now) {
  if (blinksLeft == 0) {
    return;
  }
  if (now - ledPhaseAt < BLINK_MS) {
    return;
  }
  ledPhaseAt = now;
  if (ledOn) {
    // End of an on phase.
    ledOn = false;
    digitalWrite(PIN_LED, LOW);
    blinksLeft--;
  } else {
    // End of an off gap: start the next blink.
    ledOn = true;
    digitalWrite(PIN_LED, HIGH);
  }
}

// Reads one button and updates its debounced state.
// Returns true exactly once on each debounced press edge.
bool updateButton(Button &b, unsigned long now) {
  bool raw = digitalRead(b.pin) == LOW;
  if (raw != b.rawPressed) {
    b.rawPressed = raw;
    b.rawChangedAt = now;
  }
  if (b.rawPressed != b.stablePressed && now - b.rawChangedAt >= DEBOUNCE_MS) {
    b.stablePressed = b.rawPressed;
    if (b.stablePressed) {
      b.pressedAt = now;
      b.fired = false;
      return true;
    }
    b.fired = false;  // Released: allow the next hold to fire.
  }
  return false;
}

void sendEvent(const char *line, uint8_t blinks) {
  Serial.println(line);
  startBlink(blinks);
}

void setup() {
  pinMode(PIN_SELECT, INPUT_PULLUP);
  pinMode(PIN_NEXT, INPUT_PULLUP);
  pinMode(PIN_HELP, INPUT_PULLUP);
  pinMode(PIN_LED, OUTPUT);
  digitalWrite(PIN_LED, LOW);

  Serial.begin(9600);
  Serial.println("HELLO HEARD 1");
  lastPingAt = millis();
}

void loop() {
  unsigned long now = millis();

  // SELECT and NEXT fire once on the press edge. Holding does not repeat.
  if (updateButton(selectBtn, now)) {
    sendEvent("SELECT", 1);
  }
  if (updateButton(nextBtn, now)) {
    sendEvent("NEXT", 1);
  }

  // HELP fires once per hold, only after a continuous 1000 ms press.
  updateButton(helpBtn, now);
  if (helpBtn.stablePressed && !helpBtn.fired &&
      now - helpBtn.pressedAt >= HELP_HOLD_MS) {
    helpBtn.fired = true;
    sendEvent("HELP", 3);
  }

  // Heartbeat so the app knows the switch is still connected.
  if (now - lastPingAt >= PING_MS) {
    lastPingAt += PING_MS;
    if (now - lastPingAt >= PING_MS) {
      lastPingAt = now;  // Catch up after a long stall instead of bursting.
    }
    Serial.println("PING");
  }

  updateLed(now);
}
