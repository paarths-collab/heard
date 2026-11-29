import { SwitchLineParser } from "./protocol";
import { switchHub, type SwitchHub } from "./switchHub";

/** The Web Serial parts Heard uses. Chrome on desktop provides them. */
interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}
interface SerialLike {
  requestPort(): Promise<SerialPortLike>;
}

export const BAUD_RATE = 9600;

export function webSerialAvailable(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

let active: { port: SerialPortLike; reader?: ReadableStreamDefaultReader<Uint8Array>; closed: boolean } | null = null;

/**
 * Ask the person to pick the switch box, then read its lines until it is
 * unplugged or disconnected. Must be called from a click (browser rule).
 */
export async function connectArduinoSwitch(
  hub: SwitchHub = switchHub,
  serial: SerialLike | undefined = (navigator as Navigator & { serial?: SerialLike }).serial,
): Promise<void> {
  if (!serial) {
    hub.setStatus({ error: "This browser cannot connect to a USB switch. Use Chrome on a computer." });
    return;
  }
  await disconnectArduinoSwitch(hub);
  let port: SerialPortLike;
  try {
    port = await serial.requestPort();
    await port.open({ baudRate: BAUD_RATE });
  } catch (error) {
    // Closing the picker is not an error worth showing.
    if (error instanceof DOMException && error.name === "NotFoundError") return;
    hub.setStatus({ source: null, ready: false, error: "Could not open the switch. Check the cable and try again." });
    return;
  }
  const connection: NonNullable<typeof active> = { port, closed: false };
  active = connection;
  hub.setStatus({ source: "arduino", ready: false, last: null, error: "" });
  void readLines(connection, hub);
}

async function readLines(connection: NonNullable<typeof active>, hub: SwitchHub) {
  const parser = new SwitchLineParser();
  const decoder = new TextDecoder();
  try {
    // A finished stream means the port closed or the board was unplugged:
    // stop reading rather than reopening it.
    let finished = false;
    while (connection.port.readable && !connection.closed && !finished) {
      const reader = connection.port.readable.getReader();
      connection.reader = reader;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) {
            finished = true;
            break;
          }
          for (const event of parser.push(decoder.decode(value, { stream: true })))
            hub.emit("arduino", event);
        }
      } finally {
        reader.releaseLock();
      }
    }
  } catch {
    if (!connection.closed)
      hub.setStatus({ error: "The switch was disconnected. Plug it in and connect again." });
  } finally {
    if (active === connection) {
      active = null;
      hub.setStatus({ source: null, ready: false });
    }
  }
}

export async function disconnectArduinoSwitch(hub: SwitchHub = switchHub) {
  const connection = active;
  if (!connection) return;
  connection.closed = true;
  active = null;
  try {
    await connection.reader?.cancel();
    await connection.port.close();
  } catch {
    // Already gone.
  }
  hub.setStatus({ source: null, ready: false });
}
