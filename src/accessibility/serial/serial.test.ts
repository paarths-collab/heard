import { expect, it, vi } from "vitest";
import { SwitchLineParser } from "./protocol";
import { SwitchHub } from "./switchHub";
import { BAUD_RATE, connectArduinoSwitch, disconnectArduinoSwitch } from "./webSerial";

it("parses protocol lines across chunks and ignores noise", () => {
  const parser = new SwitchLineParser();
  expect(parser.push("HELLO HEA")).toEqual([]);
  expect(parser.push("RD 1\r\nSEL")).toEqual(["HELLO"]);
  expect(parser.push("ECT\r\n\r\nPING\nNEXT\nhello\nHELP\n")).toEqual(["SELECT", "PING", "NEXT", "HELP"]);
  expect(parser.push("x".repeat(100))).toEqual([]);
  expect(parser.push("\nSELECT\n")).toEqual(["SELECT"]);
});

it("passes only actions to listeners and tracks connection status", () => {
  const hub = new SwitchHub();
  const events = vi.fn();
  hub.onEvent(events);
  hub.emit("emulator", "HELLO");
  hub.emit("emulator", "PING");
  expect(events).not.toHaveBeenCalled();
  expect(hub.getStatus()).toMatchObject({ source: "emulator", ready: true, last: "PING" });
  hub.emit("emulator", "SELECT");
  expect(events).toHaveBeenCalledWith("SELECT", "emulator");
});

it("keeps the connected Arduino visible while the emulator is running", () => {
  const hub = new SwitchHub();
  const events = vi.fn();
  hub.onEvent(events);
  hub.setStatus({ source: "arduino", ready: false });
  hub.emit("emulator", "HELLO");
  expect(hub.getStatus()).toMatchObject({ source: "arduino", ready: false });
  hub.emit("arduino", "HELLO");
  hub.emit("emulator", "SELECT");
  hub.emit("arduino", "NEXT");
  hub.emit("emulator", "PING");
  expect(hub.getStatus()).toMatchObject({
    source: "arduino",
    last: "NEXT",
    ready: true,
  });
  expect(events.mock.calls).toEqual([
    ["SELECT", "emulator"],
    ["NEXT", "arduino"],
  ]);
});

/** A fake USB serial port whose readable stream we feed by hand. */
function fakeSerial() {
  let push!: (text: string) => void;
  let end!: () => void;
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      push = (text) => controller.enqueue(new TextEncoder().encode(text));
      end = () => controller.close();
    },
  });
  const port = { open: vi.fn(async () => {}), close: vi.fn(async () => {}), readable };
  return { serial: { requestPort: vi.fn(async () => port) }, port, push: (t: string) => push(t), end: () => end() };
}

it("reads a real board's lines over Web Serial into the hub, then reports unplugging", async () => {
  const hub = new SwitchHub();
  const events = vi.fn();
  hub.onEvent(events);
  const fake = fakeSerial();
  await connectArduinoSwitch(hub, fake.serial);
  expect(fake.port.open).toHaveBeenCalledWith({ baudRate: BAUD_RATE });
  expect(hub.getStatus()).toMatchObject({ source: "arduino", ready: false });

  fake.push("HELLO HEARD 1\r\nSELECT\r\n");
  await vi.waitFor(() => expect(events).toHaveBeenCalledWith("SELECT", "arduino"));
  expect(hub.getStatus().ready).toBe(true);

  fake.end();
  await vi.waitFor(() => expect(hub.getStatus().source).toBeNull());
  expect(fake.port.close).toHaveBeenCalledOnce();
});

it("coalesces repeated clicks while the USB switch picker is open", async () => {
  const hub = new SwitchHub();
  const fake = fakeSerial();
  let pick!: (port: typeof fake.port) => void;
  const serial = {
    requestPort: vi.fn(() => new Promise<typeof fake.port>((resolve) => {
      pick = resolve;
    })),
  };
  const started = connectArduinoSwitch(hub, serial);
  await connectArduinoSwitch(hub, serial);
  expect(serial.requestPort).toHaveBeenCalledOnce();
  pick(fake.port);
  await started;
  expect(fake.port.open).toHaveBeenCalledOnce();
  await disconnectArduinoSwitch(hub);
});

it("handles a closed picker quietly, a failed open with a message, and disconnect", async () => {
  const hub = new SwitchHub();
  await connectArduinoSwitch(hub, {
    requestPort: async () => { throw new DOMException("No port selected", "NotFoundError"); },
  });
  expect(hub.getStatus().error).toBe("");
  await connectArduinoSwitch(hub, {
    requestPort: async () => ({ open: async () => { throw new Error("busy"); }, close: async () => {}, readable: null }),
  });
  expect(hub.getStatus().error).toMatch(/Could not open the switch/);

  const fake = fakeSerial();
  await connectArduinoSwitch(hub, fake.serial);
  await disconnectArduinoSwitch(hub);
  expect(fake.port.close).toHaveBeenCalled();
  expect(hub.getStatus().source).toBeNull();
  await connectArduinoSwitch(hub, undefined);
  expect(hub.getStatus().error).toMatch(/Use Chrome on a computer/);
});
