import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { essentialPhrases } from "../../../firebase/seeds";
import { ListeningSession } from "../../../listening";
import { pointerKeyboard } from "../Keyboard/testNavigation";
import { homeButton } from "../../layout/testNavigation";
import { renderScreen } from "../../layout/testScreen";

afterEach(() => vi.useRealTimers());

it("speaks a pinned phrase only after pointer dwell, shows its exact text and records one completion", async () => {
  vi.useFakeTimers();
  const { speech, ai, events, selectedResponses, phrases } =
    await renderScreen("/");
  const emit = vi.spyOn(events, "emit");
  const phrase = phrases.list()[0]!;
  const tile = screen.getByRole("button", { name: phrase.text });
  expect(tile).not.toHaveTextContent("q1");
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
  fireEvent.click(homeButton("Repeat last"));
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
  const { phrases, speech, selectedResponses, selection } = await renderScreen(
    "/",
    {
      inputMethod: "switch",
      historyEnabled: false,
    },
  );
  expect(selection.getState()).toMatchObject({
    activeSectionId: "essentials",
    level: "target",
  });
  act(() => vi.advanceTimersByTime(1500));
  expect(speech.spoken).toEqual([]);
  fireEvent.keyDown(window, { key: "Enter" });
  expect(speech.spoken).toEqual([phrases.list()[1]!.text]);
  await act(async () => {});
  expect(await selectedResponses.topRelevant("", 10)).toEqual([]);
});

it("repeats the latest completed keyboard message from Home without learning it twice", async () => {
  const { speech, selectedResponses } = await renderScreen("/");
  fireEvent.click(homeButton("Please adjust my pillow."));
  await act(async () => {});
  await act(async () => fireEvent.click(screen.getByRole("link", { name: "Keyboard" })));
  const { choose } = pointerKeyboard();
  choose("H");
  await act(async () => choose("Speak"));
  await act(async () => fireEvent.click(screen.getByRole("link", { name: "Home" })));

  const display = within(screen.getByRole("region", { name: "Speaking display" }));
  expect(display.getByText("Keyboard")).toBeVisible();
  expect(display.getByText("h")).toBeVisible();
  await act(async () => fireEvent.click(homeButton("Repeat last")));
  expect(speech.spoken).toEqual(["Please adjust my pillow.", "h", "h"]);
  expect(await selectedResponses.topRelevant("", 10)).toEqual(
    expect.arrayContaining([expect.objectContaining({ text: "h", count: 1 })]),
  );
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
  ).toEqual(["First", "Edited phrase", "Please adjust my pillow.", "More"]);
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
  // "I need help." plays an attention tone first; use a phrase that speaks at once.
  const phrase = homeButton("Thank you.");
  fireEvent.click(phrase);
  fireEvent.click(homeButton("Stop"));
  expect(stop).toHaveBeenCalledOnce();
  await act(async () => finish());
  fireEvent.click(homeButton("Thank you."));
  await act(async () => {});
  expect(screen.getByText("Voice unavailable")).toBeVisible();
  expect(emit).not.toHaveBeenCalled();
});

it("keeps every Home section and control reachable within the gaze target budget", async () => {
  vi.useFakeTimers();
  const { gazeAt, speech, selection } = await renderScreen("/", {
    inputMethod: "gaze",
  });
  expect(selection.getTargets()).toHaveLength(4);
  const help = selection
    .getTargets()
    .find((target) => target.label === "I need help.")!;
  act(() => selection.beginDwell(1500, "gaze", help.id));
  act(() => vi.advanceTimersByTime(1499));
  expect(speech.spoken).toEqual([]);
  act(() => vi.advanceTimersByTime(1));
  await act(async () => {});
  expect(speech.spoken).toEqual(["I need help."]);
  // Help offers its follow-ups within the same four-target budget.
  expect(selection.getTargets().map((target) => target.label)).toEqual([
    "I'm in pain.",
    "I can't breathe well.",
    "I need the bathroom.",
    "Home",
  ]);
  gazeAt("Home");
  gazeAt("More");
  gazeAt("Thank you.");
  await act(async () => {});
  gazeAt("More options");
  gazeAt("Conversation");
  gazeAt("Replies");
  expect(screen.getByText("No question yet")).toBeVisible();
  gazeAt("Conversation");
  gazeAt("Microphone controls");
  expect(homeButton("Record next question")).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  expect(
    screen.getByRole("button", { name: "Microphone setup" }),
  ).toBeVisible();
  gazeAt("Back");
  gazeAt("Home");
  gazeAt("More");
  gazeAt("More options");
  gazeAt("Controls");
  gazeAt("Speech controls");
  gazeAt("Repeat last");
  await act(async () => {});
  gazeAt("Stop");
  expect(speech.spoken).toEqual(["I need help.", "Thank you.", "Thank you."]);
  gazeAt("Home");
  gazeAt("More");
  gazeAt("More options");
  gazeAt("Controls");
  gazeAt("More options");
  gazeAt("Settings");
  expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
});

it("Start conversation in Private mode without local speech shows why transcription is unavailable", async () => {
  const getUserMedia = vi.fn();
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia } });
  await renderScreen("/");
  expect(
    screen.getByRole("status", { name: "Listening status" }),
  ).toHaveTextContent("Listening off");
  fireEvent.click(homeButton("Start conversation"));
  expect(
    await screen.findByText(
      /^Transcription unavailable: Private mode never sends audio to the cloud/,
    ),
  ).toBeVisible();
  expect(getUserMedia).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it("stops opening capture when the patient chooses to write before a question is available", async () => {
  const getUserMedia = vi.fn(() => new Promise<MediaStream>(() => {}));
  const stop = vi.spyOn(ListeningSession.prototype, "stop");
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
  try {
    await renderScreen("/", {
      privacyMode: "smartHybrid",
      consent: { cloudText: false, cloudAudio: true },
    });
    fireEvent.click(homeButton("Start conversation"));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    fireEvent.click(homeButton("Keyboard"));
    expect(screen.getByRole("heading", { name: "Keyboard" })).toBeVisible();
    expect(stop).toHaveBeenCalledOnce();
  } finally {
    stop.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("uses Q1 for an unpinned personal request and speaks it only after confirmation", async () => {
  vi.useFakeTimers();
  const phrase = "Please put on my audiobook.";
  const { selection, speech } = await renderScreen(
    "/",
    { inputMethod: "gaze" },
    [
      ...essentialPhrases,
      {
        code: "q1",
        text: phrase,
        category: "custom",
        pinned: false,
        displayOrder: 6,
      },
    ],
  );
  expect(screen.queryByRole("button", { name: phrase })).toBeNull();
  function dwell(label: string) {
    const targets = selection.getTargets();
    expect(targets.length).toBeLessThanOrEqual(4);
    expect(screen.getAllByRole("button")).toHaveLength(targets.length);
    const target = targets.find((item) => item.label === label);
    expect(target).toBeDefined();
    act(() => {
      selection.beginDwell(1000, "gaze", target!.id);
      vi.advanceTimersByTime(1600);
    });
  }
  dwell("More");
  expect(homeButton("Keyboard")).toHaveTextContent("0 1 2");
  dwell("Keyboard");
  await act(async () => {});
  expect(screen.getByRole("button", { name: "Letters" })).toHaveTextContent(
    "O P Q R S T",
  );
  dwell("Letters");
  await act(async () => {});
  for (const label of ["More options", "O–T", "O–Q", "Q", "Numbers", "0–2", "1"])
    dwell(label);
  expect(screen.getByRole("region", { name: "Composition" })).toHaveTextContent(
    /^q1$/,
  );
  dwell("q1 · " + phrase);
  expect(screen.getByRole("region", { name: "Composition" })).toHaveTextContent(
    phrase,
  );
  dwell("Message controls");
  dwell("Editing");
  expect(speech.spoken).toEqual([]);
  dwell("Speak");
  await act(async () => {});
  expect(speech.spoken).toEqual([phrase]);
});

it("uses a heard question to compose two words before the communicator chooses Speak", async () => {
  vi.useFakeTimers();
  const { browserListeningDeps } = await import("../../../listening");
  const question = "Would you like tea or coffee?";
  let level = 0.01;
  const close = vi.fn();
  vi.spyOn(browserListeningDeps, "localSpeechAvailable").mockResolvedValue(
    true,
  );
  vi.spyOn(browserListeningDeps, "openMicrophone").mockResolvedValue({
    stream: {} as MediaStream,
    level: () => level,
    close,
  });
  vi.spyOn(browserListeningDeps, "createCapture").mockReturnValue({
    cancel: vi.fn(),
    finish: async () => ({
      text: question,
      route: "local-speech",
      latencyMs: 5,
    }),
  });
  const { ai, speech, selectedResponses } = await renderScreen("/");
  const predict = vi.spyOn(ai, "predictNextWords").mockResolvedValue({
    suggestions: ["please"],
    inferenceSource: "ON_DEVICE",
    latencyMs: 2,
  });
  const click = (name: string) => {
    if (["Record next question", "Build a reply"].includes(name))
      fireEvent.click(homeButton(name));
    else pointerKeyboard().choose(name);
  };
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  await act(async () => click("Record next question"));
  await advance(1200);
  level = 0.3;
  await advance(950);
  level = 0.01;
  await advance(900);
  await act(async () => click("Build a reply"));
  expect(close).toHaveBeenCalled();
  click("tea");
  await advance(400);
  expect(predict).toHaveBeenCalledWith(
    question,
    "tea ",
    expect.any(AbortSignal),
  );
  click("please");
  expect(screen.getByRole("region", { name: "Composition" })).toHaveTextContent(
    "tea please",
  );
  expect(speech.spoken).toEqual([]);
  expect(await selectedResponses.topRelevant("", 2)).toEqual([]);
  await act(async () => click("Speak"));
  expect(speech.spoken).toEqual(["tea please"]);
  expect(await selectedResponses.topRelevant("", 2)).toMatchObject([
    { text: "tea please", count: 1 },
  ]);
});

it("shows a relative's shared picture on the phrase and restores its symbol after removal", async () => {
  const { phrases } = await renderScreen("/");
  const phrase = phrases.list()[0]!;
  const photo = "data:image/jpeg;base64,/9j/2Q==";
  const tile = screen.getByRole("button", { name: phrase.text });
  await act(async () => phrases.update(phrase.id, { photo }));
  expect(tile.querySelector("img")).toHaveAttribute("src", photo);
  await act(async () => phrases.update(phrase.id, { photo: null }));
  expect(tile.querySelector("img")).toBeNull();
  expect(tile).toHaveTextContent(phrase.text);
});

it("automatically suggests replies to two natural questions in one conversation and speaks only a selection", async () => {
  vi.useFakeTimers();
  const { browserListeningDeps } = await import("../../../listening");
  let level = 0.01;
  let question = "Would you like a cup of tea?";
  const close = vi.fn();
  vi.spyOn(browserListeningDeps, "localSpeechAvailable").mockResolvedValue(
    true,
  );
  vi.spyOn(browserListeningDeps, "openMicrophone").mockResolvedValue({
    stream: {} as MediaStream,
    level: () => level,
    close,
  });
  vi.spyOn(browserListeningDeps, "createCapture").mockImplementation(() => ({
    cancel: vi.fn(),
    finish: async () => ({
      text: question,
      route: "local-speech",
      latencyMs: 5,
    }),
  }));
  const { ai, speech, selectedResponses } = await renderScreen("/");
  const generate = vi.spyOn(ai, "generateReplies");
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  await act(async () => fireEvent.click(homeButton("Start conversation")));
  await advance(1200);
  const speakQuestion = async () => {
    level = 0.3;
    await advance(1000);
    level = 0.01;
    await advance(900);
  };
  await speakQuestion();
  expect(generate).toHaveBeenCalledTimes(1);
  expect(generate.mock.calls[0]?.[0].question).toBe(question);
  const replies = within(screen.getByRole("region", { name: "Replies" }));
  expect(
    replies.getByRole("button", { name: "Yes, please. Device AI" }),
  ).toBeVisible();
  expect(speech.spoken).toEqual([]);
  expect(await selectedResponses.topRelevant("", 10)).toEqual([]);
  await act(async () =>
    fireEvent.click(
      replies.getByRole("button", { name: "Yes, please. Device AI" }),
    ),
  );
  expect(speech.spoken).toEqual(["Yes, please."]);
  question = "Would you prefer water?";
  await speakQuestion();
  expect(generate).toHaveBeenCalledTimes(2);
  expect(generate.mock.calls[1]?.[0].question).toBe(question);
  expect(
    replies.getByRole("button", { name: "No, thank you. Cloud AI" }),
  ).toBeVisible();
  expect(speech.spoken).toEqual(["Yes, please."]);
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(homeButton("Stop listening"));
  expect(close).toHaveBeenCalledOnce();
});

it("cancels an in-progress selection when orientation changes instead of speaking a moved target", async () => {
  vi.useFakeTimers();
  const { selection, speech } = await renderScreen("/");
  const help = selection
    .getTargets()
    .find((target) => target.label === "I need help.")!;
  act(() => selection.beginDwell(1000, "gaze", help.id));
  act(() => vi.advanceTimersByTime(500));
  fireEvent(window, new Event("orientationchange"));
  act(() => vi.advanceTimersByTime(1000));
  expect(selection.getState().dwellTargetId).toBeNull();
  expect(speech.spoken).toEqual([]);
});
