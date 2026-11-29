// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseIntelHex, SwitchBoxEmulator } from "./emulator";
import { SwitchLineParser, type SwitchEvent } from "./protocol";

// The real compiled firmware, the same file a physical Uno is flashed with.
const hex = readFileSync("public/firmware/heard-switch.hex", "utf8");

function boot(minPressMs?: number) {
  const parser = new SwitchLineParser();
  const events: SwitchEvent[] = [];
  const leds: boolean[] = [];
  const board = new SwitchBoxEmulator(
    hex,
    (text) => events.push(...parser.push(text)),
    (on) => leds.push(on),
    minPressMs,
  );
  return { board, events, leds };
}

it("parses Intel HEX into flash", () => {
  const flash = parseIntelHex(":0400000001020304F2\n:00000001FF\n");
  expect([...flash.slice(0, 5)]).toEqual([1, 2, 3, 4, 0]);
  expect(parseIntelHex(hex)[0]).toBe(0x0c); // reset vector: jmp
});

it("boots the real firmware and says hello", () => {
  const { board, events } = boot();
  board.run(200);
  expect(events).toEqual(["HELLO"]);
});

it("sends SELECT and NEXT once per press, debounced, and blinks the LED", () => {
  const { board, events, leds } = boot();
  board.run(100);
  board.setButton("select", true);
  board.run(300); // held: must not repeat
  board.setButton("select", false);
  board.run(100);
  board.setButton("next", true);
  board.run(100);
  board.setButton("next", false);
  board.run(100);
  expect(events).toEqual(["HELLO", "SELECT", "NEXT"]);
  expect(leds).toContain(true);
});

it("ignores a bounce shorter than the debounce time", () => {
  const { board, events } = boot(0);
  board.run(100);
  board.setButton("select", true);
  board.run(10);
  board.setButton("select", false);
  board.run(100);
  expect(events).toEqual(["HELLO"]);
});

it("sends HELP only after a one-second hold, once per hold", () => {
  const { board, events } = boot();
  board.run(100);
  board.setButton("help", true);
  board.run(600);
  expect(events).toEqual(["HELLO"]);
  board.run(1500); // keep holding: still only once
  board.setButton("help", false);
  board.run(100);
  expect(events).toEqual(["HELLO", "HELP"]);
});

it("pings every five seconds", () => {
  const { board, events } = boot();
  board.run(5300);
  expect(events).toEqual(["HELLO", "PING"]);
});

it("registers a very quick tap, as a real finger press would", () => {
  const { board, events } = boot();
  board.run(100);
  board.setButton("select", true);
  board.setButton("select", false); // released before any chip time passed
  board.run(100);
  expect(events).toEqual(["HELLO", "SELECT"]);
});
