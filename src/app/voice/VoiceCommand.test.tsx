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

function installRecognizer(status: string | Promise<string>) {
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
  expect(screen.getByText(/Download English speech once/)).toBeVisible();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open Microphone setup" })));
  expect(await screen.findByRole("button", { name: "Download English speech" }, { timeout: 5000 })).toBeVisible();
  expect(last).toBeNull();
});

it.each([
  ["unavailable", /On-device English speech is unavailable/, false],
  ["downloading", /English speech is downloading/, true],
  ["error", /Could not check on-device speech/, true],
])("explains %s local speech without starting capture", async (status, message, canPrepare) => {
  installRecognizer(status as string);
  await renderScreen("/");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  expect(screen.getByText(message as RegExp)).toBeVisible();
  expect(!!screen.queryByRole("button", { name: "Open Microphone setup" })).toBe(canPrepare);
  expect(last).toBeNull();
});

it("reports microphone capture failure rather than claiming no speech was heard", async () => {
  installRecognizer("available");
  await renderScreen("/");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  act(() => {
    last!.onerror!({ error: "audio-capture" });
    last!.onend!();
  });
  expect(screen.getByText(/microphone is unavailable or busy/)).toBeVisible();
  expect(screen.queryByText(/Didn't hear anything/)).toBeNull();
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
  expect(stop).not.toHaveBeenCalled(); // pause retains the current question
  say("stop listening");
  expect(stop).toHaveBeenCalledOnce();
  expect(screen.getByText(/Listening is off/)).toBeVisible();
  expect(start).toHaveBeenCalledTimes(1); // not resumed after "stop listening"
});

it("does not start voice capture after unmount during a readiness check", async () => {
  let available!: (status: string) => void;
  installRecognizer(new Promise((resolve) => { available = resolve; }));
  const { view } = await renderScreen("/");
  fireEvent.click(screen.getByRole("button", { name: "Voice command" }));
  expect(screen.getByRole("button", { name: "Voice command" })).toBeDisabled();
  view.unmount();
  await act(async () => available("available"));
  expect(last).toBeNull();
});

it("does not start a conversation from an interim voice result", async () => {
  installRecognizer("available");
  await renderScreen("/");
  const start = vi.spyOn(ListeningSession.prototype, "start").mockResolvedValue();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Voice command" })));
  act(() => last!.onresult!({
    results: { length: 1, 0: { isFinal: false, 0: { transcript: "Start conversation" } } },
  }));
  act(() => last!.onend!());
  expect(start).not.toHaveBeenCalled();
  expect(screen.getByText(/Didn't hear anything/)).toBeVisible();
});
