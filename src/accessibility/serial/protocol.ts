/**
 * Heard switch protocol: newline-terminated ASCII lines from the Arduino
 * switch box (firmware/heard-switch). The same lines arrive from a real board
 * over Web Serial and from the emulated board in the Hardware Lab.
 */
export type SwitchEvent = "HELLO" | "SELECT" | "NEXT" | "HELP" | "PING";

const EVENTS = new Set<string>(["SELECT", "NEXT", "HELP", "PING"]);
/** A line longer than this is noise, not a message; drop it. */
const MAX_LINE = 64;

/**
 * Splits incoming text into protocol events. Keeps a partial line between
 * chunks, ignores carriage returns, blank lines and anything unknown.
 */
export class SwitchLineParser {
  private buffer = "";

  push(chunk: string): SwitchEvent[] {
    this.buffer += chunk.replace(/\r/g, "");
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() ?? "";
    if (this.buffer.length > MAX_LINE) this.buffer = "";
    const events: SwitchEvent[] = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (/^HELLO HEARD \d+$/.test(line)) events.push("HELLO");
      else if (EVENTS.has(line)) events.push(line as SwitchEvent);
    }
    return events;
  }
}
