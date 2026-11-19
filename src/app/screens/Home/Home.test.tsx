import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ListeningSession } from "../../../listening";
import { renderScreen } from "../../layout/testScreen";

afterEach(() => vi.useRealTimers());

it("speaks a pinned phrase only after pointer dwell, shows its exact text and records one completion", async () => {
  vi.useFakeTimers();
  const { speech, ai, events, selectedResponses, phrases } =
    await renderScreen("/");
  const emit = vi.spyOn(events, "emit");
  const phrase = phrases.list()[0]!;
  const tile = screen.getByRole("button", { name: phrase.text });
  vi.spyOn(tile, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 120, 120),
  );
  fireEvent(
    tile,
    new MouseEvent("pointermove", { bubbles: true, clientX: 4, clientY: 4 }),
  );
  act(() => vi.advanceTimersByTime(1499));
  expect(speech.spoken).toEqual([]);
  act(() => vi.advanceTimersByTime(1));
  const display = within(
    screen.getByRole("region", { name: "Speaking display" }),
  );
  expect(display.getByText(phrase.text)).toBeVisible();
  expect(display.getByText("Speaking")).toBeVisible();
  expect(emit).not.toHaveBeenCalled();
  await act(async () => {});
  expect(display.getByText("Saved phrase")).toBeVisible();
  expect(display.queryByText("Speaking")).toBeNull();
  expect(speech.spoken).toEqual([phrase.text]);
  expect(emit.mock.calls).toEqual([
    [{ type: "phrase-spoken", origin: "saved-phrase" }],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Repeat last" }));
  await act(async () => {});
  expect(speech.spoken).toEqual([phrase.text, phrase.text]);
  expect(emit).toHaveBeenCalledTimes(1);
  expect(await selectedResponses.topRelevant("", 10)).toMatchObject([
    { text: phrase.text, count: 1 },
  ]);
  expect(ai.calls).toEqual({ replies: 0, abbreviation: 0, transcribe: 0 });
});

it("scans sections then phrases with Space and Enter, respecting disabled history", async () => {
  vi.useFakeTimers();
  const { phrases, speech, selectedResponses } = await renderScreen("/", {
    inputMethod: "switch",
    historyEnabled: false,
  });
  const essentials = screen.getByRole("region", { name: "Essentials" });
  for (let i = 0; i < 5 && essentials.dataset.focused !== "true"; i++)
    act(() => vi.advanceTimersByTime(1500));
  expect(essentials).toHaveAttribute("data-focused", "true");
  fireEvent.keyDown(window, { key: " " });
  act(() => vi.advanceTimersByTime(1500));
  expect(speech.spoken).toEqual([]);
  fireEvent.keyDown(window, { key: "Enter" });
  expect(speech.spoken).toEqual([phrases.list()[1]!.text]);
  await act(async () => {});
  expect(await selectedResponses.topRelevant("", 10)).toEqual([]);
});

it("updates pinned order from the repo and cancels a dwell when a phrase changes", async () => {
  vi.useFakeTimers();
  const { phrases, selection, speech } = await renderScreen("/");
  const original = phrases.list()[0]!;
  act(() => selection.beginDwell(1500, "pointer", "essentials/" + original.id));
  await act(() => phrases.update(original.id, { text: "Edited phrase" }));
  act(() => vi.advanceTimersByTime(1500));
  expect(speech.spoken).toEqual([]);
  await act(async () => {
    await phrases.create({
      text: "First",
      category: "social",
      pinned: true,
      displayOrder: -1,
    });
    await phrases.create({
      text: "Unpinned",
      category: "essentials",
      pinned: false,
      displayOrder: -2,
    });
  });
  expect(
    within(screen.getByRole("region", { name: "Essentials" }))
      .getAllByRole("button")
      .map((tile) => tile.getAttribute("aria-label")),
  ).toEqual([
    "First",
    "Edited phrase",
    "Please adjust my pillow.",
    "I need help.",
  ]);
});

it("stops pending speech and reports playback errors without emitting a completion", async () => {
  const { speech, events } = await renderScreen("/");
  const emit = vi.spyOn(events, "emit");
  const stop = vi.spyOn(speech, "stop");
  let finish!: () => void;
  vi.spyOn(speech, "speak")
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockRejectedValueOnce(new Error("Voice unavailable"));
  const phrase = screen.getByRole("button", { name: "I need help." });
  fireEvent.click(phrase);
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(stop).toHaveBeenCalledOnce();
  await act(async () => finish());
  fireEvent.click(phrase);
  await act(async () => {});
  expect(screen.getByText("Voice unavailable")).toBeVisible();
  expect(emit).not.toHaveBeenCalled();
});

it("keeps every Home section and control reachable within the gaze target budget", async () => {
  const { gazeAt, speech, selection } = await renderScreen("/", {
    inputMethod: "gaze",
  });
  expect(selection.getTargets()).toHaveLength(4);
  gazeAt("Replies");
  expect(screen.getByText("No question yet")).toBeVisible();
  gazeAt("Sections");
  gazeAt("Essentials");
  gazeAt("More options");
  gazeAt("Thank you.");
  await act(async () => {});
  gazeAt("Previous options");
  gazeAt("Sections");
  gazeAt("Speech controls");
  expect(selection.getTargets()).toHaveLength(4);
  expect(
    screen.getByRole("button", { name: "Record next question" }),
  ).not.toHaveAttribute("aria-disabled", "true");
  gazeAt("Repeat last");
  await act(async () => {});
  gazeAt("Stop");
  expect(speech.spoken).toEqual(["Thank you.", "Thank you."]);
  gazeAt("Sections");
  gazeAt("Actions");
  gazeAt("More options");
  expect(
    screen.getByRole("button", { name: "Start listening" }),
  ).not.toHaveAttribute("aria-disabled", "true");
  gazeAt("Settings");
  expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
});

it("Start listening in Private mode without local speech shows why transcription is unavailable", async () => {
  const getUserMedia = vi.fn();
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia } });
  await renderScreen("/");
  expect(
    screen.getByRole("status", { name: "Listening status" }),
  ).toHaveTextContent("Listening off");
  fireEvent.click(screen.getByRole("button", { name: "Start listening" }));
  expect(
    await screen.findByText(
      /^Transcription unavailable: Private mode never sends audio to the cloud/,
    ),
  ).toBeVisible();
  expect(getUserMedia).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it("stops listening before leaving Home for a screen without microphone controls", async () => {
  const getUserMedia = vi.fn(() => new Promise<MediaStream>(() => {}));
  const stop = vi.spyOn(ListeningSession.prototype, "stop");
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
  try {
    await renderScreen("/", {
      privacyMode: "smartHybrid",
      consent: { cloudText: false, cloudAudio: true },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start listening" }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Keyboard" }));
    expect(screen.getByRole("heading", { name: "Keyboard" })).toBeVisible();
    expect(stop).toHaveBeenCalledOnce();
  } finally {
    stop.mockRestore();
    vi.unstubAllGlobals();
  }
});
