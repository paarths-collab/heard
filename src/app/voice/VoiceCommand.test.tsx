import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ListeningSession } from "../../listening/ListeningSession";
import { renderScreen } from "../layout/testScreen";

interface FakeRecognition {
  processLocally: boolean;
  onresult: ((event: { results: unknown }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
let last: FakeRecognition | null = null;

function installRecognizer(status: string) {
  class Recognizer {
    lang = "";
    continuous = false;
    interimResults = false;
    processLocally = false;
    onresult: FakeRecognition["onresult"] = null;
    onend: FakeRecognition["onend"] = null;
    onerror: FakeRecognition["onerror"] = null;
    constructor() {
      last = this as unknown as FakeRecognition;
    }
    start() {}
    stop() {
      this.onend?.();
    }
    abort() {}
    static available = vi.fn(async () => status);
  }
  vi.stubGlobal("SpeechRecognition", Recognizer);
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  last = null;
});

function say(text: string) {
  act(() => last!.onresult!({ results: { length: 1, 0: { isFinal: true, 0: { transcript: text } } } }));
  act(() => last!.onend!());
}

it("opens the page a spoken command asks for, recognising speech on the device only", async () => {
  installRecognizer("available");
  await renderScreen("/");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  expect(last!.processLocally).toBe(true);
  expect(screen.getByText(/Listening…/)).toBeVisible();
  say("I want to change privacy");
  expect(await screen.findByText(/Opening Privacy settings/)).toBeVisible();
  // The settings page loads its preferences first.
  expect(await screen.findByText(/Current mode/, undefined, { timeout: 5000 })).toBeVisible();
});

it("explains unmatched speech with examples", async () => {
  installRecognizer("available");
  await renderScreen("/");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  say("the weather is nice");
  expect(screen.getByText(/not a command I know. Try: Start conversation/)).toBeVisible();
});

it("asks for one-time on-device setup instead of sending audio anywhere", async () => {
  installRecognizer("downloadable");
  await renderScreen("/");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  expect(last).toBeNull();
  expect(screen.getByText(/Set up on-device speech once/)).toBeVisible();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open Microphone settings" })));
  expect(await screen.findByRole("heading", { name: /Microphone/ }, { timeout: 5000 })).toBeVisible();
});

it("opens the conversation, which lives on Home, when asked in plain words", async () => {
  installRecognizer("available");
  await renderScreen("/settings");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  say("I want to go to the conversation page");
  expect(await screen.findByRole("region", { name: "Conversation" }, { timeout: 5000 })).toBeVisible();
  expect(screen.getByRole("button", { name: "Start conversation" })).toBeVisible();
});

it("starts and stops listening by voice", async () => {
  installRecognizer("available");
  await renderScreen("/");
  const start = vi.spyOn(ListeningSession.prototype, "start").mockResolvedValue();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  say("start the conversation");
  await vi.waitFor(() => expect(start).toHaveBeenCalledWith("auto"));

  vi.spyOn(ListeningSession.prototype, "active", "get").mockReturnValue(true);
  const stop = vi.spyOn(ListeningSession.prototype, "stop");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  expect(stop).toHaveBeenCalled(); // paused while the command is heard
  say("stop listening");
  expect(screen.getByText(/Listening is off/)).toBeVisible();
  expect(start).toHaveBeenCalledTimes(1); // not resumed after "stop listening"
});
