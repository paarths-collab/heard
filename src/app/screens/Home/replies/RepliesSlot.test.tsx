import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { SelectionController } from "../../../../accessibility/controller/SelectionController";
import type {
  AIErrorKind,
  AIResult,
  LocalPreferences,
} from "../../../../contracts";
import {
  FakeAIService,
  FakeSpeechService,
  InMemoryConversationStore,
  InMemoryEvaluationRepo,
  InMemoryPhraseRepo,
  InMemoryPreferencesRepo,
  InMemorySelectedResponsesRepo,
  SimpleEventBus,
} from "../../../../contracts/fakes";
import App from "../../../App";
import { homeButton } from "../../../layout/testNavigation";
import { ServicesProvider } from "../../../services/ServicesProvider";

const flush = () => act(async () => {});
afterEach(() => vi.useRealTimers());

async function home(
  ai = new FakeAIService(),
  prefs: Partial<LocalPreferences> = {},
) {
  const services = {
    ai,
    conversation: new InMemoryConversationStore(),
    speech: new FakeSpeechService(),
    phrases: new InMemoryPhraseRepo(),
    preferences: new InMemoryPreferencesRepo(prefs),
    selectedResponses: new InMemorySelectedResponsesRepo(),
    events: new SimpleEventBus(),
    evaluation: new InMemoryEvaluationRepo(),
    selection: new SelectionController(),
  };
  services.selection.setCooldownMs(0);
  const view = render(
    <MemoryRouter>
      <ServicesProvider services={services}>
        <App />
      </ServicesProvider>
    </MemoryRouter>,
  );
  await flush();
  fireEvent.click(homeButton("Replies"));
  const ask = (text: string, addressed = true) =>
    act(async () => {
      services.conversation.addUtterance(text, addressed);
    });
  return { ...services, ask, unmount: view.unmount };
}

const row = () => within(screen.getByRole("region", { name: "Replies" }));
function replyButton(name: string | RegExp) {
  for (let page = 0; page < 8; page++) {
    const found = row().queryByRole("button", { name });
    if (found) return found;
    const next = row().queryByRole("button", {
      name: /^(Next|First) reply page$/,
    });
    if (!next) break;
    fireEvent.click(next);
  }
  return row().getByRole("button", { name });
}
const click = (name: string) => fireEvent.click(replyButton(name));

it("shows local choices immediately, keeps their badges on duplicates and speaks only the selected result", async () => {
  vi.useFakeTimers();
  const ai = new FakeAIService({
    replies: ["I need help.", "No thanks."],
    delayMs: 128,
  });
  const { ask, selectedResponses, speech, events, selection } = await home(ai);
  const generate = vi.spyOn(ai, "generateReplies");
  const emit = vi.spyOn(events, "emit");
  await selectedResponses.record("Please stay.", "help");
  await ask("Would you like help?");

  expect(row().getByText("Generating replies…")).toBeVisible();
  expect(
    row().getByRole("button", { name: "I need help. Saved phrase" }),
  ).toBeVisible();
  expect(
    row().getByRole("button", { name: "Please stay. Chosen 1 time. Selected history" }),
  ).toBeVisible();
  expect(generate.mock.calls[0]?.[0]).toEqual({
    question: "Would you like help?",
    recentUtterances: ["Would you like help?"],
    // Every approved phrase; the AI service keeps the 5 closest in meaning.
    phrases: expect.arrayContaining(["I need help.", "Please adjust my pillow."]),
    selectedHistory: ["Please stay."],
    language: "en",
    // The compressed memory always travels with the request; the gateway gates it per route.
    memory: expect.objectContaining({
      favourites: [],
      topics: ["help"],
      source: { chosenReplies: 1, notes: 0 },
    }),
  });
  await act(() => vi.advanceTimersByTimeAsync(128));
  const device = replyButton("No thanks. Device AI");
  expect(within(device).getByText("128 ms")).toBeVisible();
  expect(replyButton("I need help. Saved phrase")).toBeVisible();
  expect(replyButton("More options")).toBeVisible();
  expect(await selectedResponses.topRelevant("", 10)).toHaveLength(1);
  expect(speech.spoken).toEqual([]);

  await ask("What do you think?");
  await act(() => vi.advanceTimersByTimeAsync(128));
  expect(row().queryByText("Device AI")).toBeNull();
  expect(row().getAllByText("Cloud AI")).toHaveLength(2);
  const target = selection
    .getTargets("replies")
    .find((item) => item.label.startsWith("No thanks."))!;
  act(() => selection.focus(target.id));
  expect(speech.spoken).toEqual([]);
  act(() => expect(selection.confirm("pointer")).toBe(true));
  await flush();
  expect(speech.spoken).toEqual(["No thanks."]);
  const display = within(
    screen.getByRole("region", { name: "Speaking display" }),
  );
  expect(display.getByText("No thanks.")).toBeVisible();
  expect(display.getByText("Cloud AI")).toBeVisible();
  fireEvent.click(homeButton("Repeat last"));
  await flush();
  expect(speech.spoken).toEqual(["No thanks.", "No thanks."]);
  expect(emit.mock.calls).toEqual([
    [{ type: "phrase-spoken", origin: "cloud-ai" }],
  ]);
  expect(await selectedResponses.topRelevant("think", 1)).toMatchObject([
    {
      text: "No thanks.",
      count: 1,
      keywords: expect.arrayContaining(["think"]),
    },
  ]);
});

it("bounds personal context and renders at most four distinct suggestions", async () => {
  const { ask, ai, phrases, selectedResponses } = await home();
  for (let i = 0; i < 7; i++) {
    await act(() =>
      phrases.create({
        text: "Tea option " + i,
        pinned: false,
        category: "daily",
        displayOrder: i,
      }),
    );
    await selectedResponses.record("Past answer " + i, "Tea");
  }
  const generate = vi.spyOn(ai, "generateReplies");
  await ask("One", false);
  await ask("Two", false);
  await ask("Three", false);
  await ask("Tea?");
  expect(generate).toHaveBeenCalledOnce();
  const [context] = generate.mock.calls[0]!;
  expect(context.recentUtterances).toEqual(["Two", "Three", "Tea?"]);
  // All approved phrases go to the AI service, which bounds the prompt to 5.
  expect(context.phrases).toEqual(expect.arrayContaining(Array.from({ length: 7 }, (_, i) => "Tea option " + i)));
  expect(context.selectedHistory).toHaveLength(3);
  const suggestions = new Set<string>();
  for (let page = 0; page < 5; page++) {
    row()
      .queryAllByRole("button", {
        name: /(?:Device AI|Cloud AI|Saved phrase|Selected history)$/,
      })
      .forEach((b) => suggestions.add(b.getAttribute("aria-label")!));
    const next = row().queryByRole("button", { name: "Next reply page" });
    if (!next) break;
    fireEvent.click(next);
  }
  expect(suggestions.size).toBe(4);
});

it("adapts only after a confirmed choice and retrieves it before the next AI response", async () => {
  const ai = new FakeAIService({ replies: ["Tea without sugar, please.", "Water, please.", "Not now."] });
  const { ask, selectedResponses, speech } = await home(ai);
  await ask("Tea or water?");
  expect(await selectedResponses.topRelevant("tea", 5)).toEqual([]);
  click("Tea without sugar, please. Device AI");
  await flush();
  expect(speech.spoken).toEqual(["Tea without sugar, please."]);
  const generate = vi.spyOn(ai, "generateReplies").mockImplementation(() => new Promise(() => {}));
  await ask("Would you like tea or water?");
  expect(generate).toHaveBeenCalledOnce();
  expect(replyButton("Tea without sugar, please. Chosen 1 time. Selected history")).toBeVisible();
  expect(row().getByText("Chosen 1 time")).toBeVisible();
  expect(speech.spoken).toHaveLength(1);
  click("Tea without sugar, please. Chosen 1 time. Selected history");
  await flush();
  await ask("Tea or water?");
  expect(replyButton("Tea without sugar, please. Chosen 2 times. Selected history")).toBeVisible();
  expect(await selectedResponses.topRelevant("tea", 1)).toMatchObject([{ count: 2 }]);
});

it("carries a helper-entered question into assisted word writing", async () => {
  const { speech, selectedResponses } = await home();
  click("Enter a question");
  fireEvent.change(screen.getByLabelText("Question from family"), { target: { value: "Tea or water?" } });
  fireEvent.click(screen.getByRole("button", { name: "Get replies" }));
  await flush();
  click("Build a reply");
  await flush();
  fireEvent.click(screen.getByRole("button", { name: "Predictions" }));
  await flush();
  expect(screen.getAllByText("From question")).toHaveLength(2);
  expect(speech.spoken).toEqual([]);
  expect(await selectedResponses.topRelevant("", 10)).toEqual([]);
});

it("shows the active personal context and aborts stale replies when it changes", async () => {
  const { ask, ai, preferences } = await home();
  const generate = vi.spyOn(ai, "generateReplies").mockImplementation(() => new Promise(() => {}));
  await ask("Tea or water?");
  await act(async () => preferences.update({ communicationProfile: { style: "brief", shareWithCloud: false, notes: [{ id: "tea", kind: "preference", cues: "tea water", text: "No sugar, please." }] } }));
  expect(generate.mock.calls[0]?.[1]?.aborted).toBe(true);
  expect(row().getByText("Brief style · 1 relevant confirmed note")).toBeVisible();
  await act(async () => preferences.update({ privacyMode: "smartHybrid", consent: { cloudText: true, cloudAudio: false } }));
  expect(row().getByText("Notes and style kept out of hybrid/cloud prompts.")).toBeVisible();
});

it("aborts superseded requests and discards late success after replacement, clear and unmount", async () => {
  const { ask, ai, conversation, unmount, speech } = await home();
  const pending: Array<(result: AIResult) => void> = [];
  const generate = vi
    .spyOn(ai, "generateReplies")
    .mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
  const answer = (text: string): AIResult => ({
    suggestions: [text],
    inferenceSource: "ON_DEVICE",
    latencyMs: 10,
  });
  await ask("First?");
  await ask("Second?");
  const signals = generate.mock.calls.map(([, signal]) => signal);
  expect(signals[0]?.aborted).toBe(true);
  expect(signals[1]?.aborted).toBe(false);
  expect(signals[0]).not.toBe(signals[1]);
  await act(async () => pending[1]!(answer("Current reply")));
  await act(async () => pending[0]!(answer("Stale reply")));
  expect(row().getByText("Current reply")).toBeVisible();
  expect(row().queryByText("Stale reply")).toBeNull();
  await ask("Third?");
  act(() => conversation.clear());
  expect(generate.mock.calls[2]?.[1]?.aborted).toBe(true);
  await act(async () => pending[2]!(answer("Cleared reply")));
  expect(row().getByText("No question yet")).toBeVisible();
  expect(row().queryByText("Cleared reply")).toBeNull();
  await ask("Fourth?");
  unmount();
  expect(generate.mock.calls[3]?.[1]?.aborted).toBe(true);
  expect(speech.spoken).toEqual([]);
});

it.each(["cancel", "complete"])(
  "holds the question, targets and handlers through dwell %s",
  async (end) => {
    vi.useFakeTimers();
    const { ask, selection, ai, speech, selectedResponses } = await home(
      new FakeAIService({ replies: ["First answer"], delayMs: 20 }),
    );
    await ask("First question?");
    await act(() => vi.advanceTimersByTimeAsync(20));
    const first = row().getByText("First answer").closest("button");
    act(() => selection.beginDwell(500, "pointer", "replies/suggestion-0"));
    ai.replies = ["Second answer"];
    await ask("Second question?");
    await act(() => vi.advanceTimersByTimeAsync(20));
    expect(row().getByText("First question?")).toBeVisible();
    expect(row().getByText("First answer").closest("button")).toBe(first);
    expect(row().queryByText("Second answer")).toBeNull();
    expect(selection.getState().dwellTargetId).toBe("replies/suggestion-0");
    if (end === "cancel") {
      act(() => selection.cancelDwell());
      expect(speech.spoken).toEqual([]);
    } else {
      await act(() => vi.advanceTimersByTimeAsync(480));
      expect(speech.spoken).toEqual(["First answer"]);
      expect(await selectedResponses.topRelevant("", 1)).toMatchObject([
        { keywords: ["first", "question"] },
      ]);
    }
    expect(row().getByText("Second question?")).toBeVisible();
    expect(row().getByText("Second answer")).toBeVisible();
  },
);

it.each([false, true])(
  "requires confirmation and preserves cloudAudio=%s and other preferences",
  async (cloudAudio) => {
    const ai = new FakeAIService({
      status: "unavailable",
      failWith: "model-unavailable",
    });
    const { ask, preferences, speech } = await home(ai, {
      consent: { cloudText: false, cloudAudio },
      listeningSessionMinutes: 12,
    });
    const before = await preferences.get();
    expect(
      row().getByText(
        "On-device AI isn't available in this browser. Saved communication still works.",
      ),
    ).toBeVisible();
    fireEvent.click(homeButton("I need help."));
    await flush();
    expect(speech.spoken).toEqual(["I need help."]);
    expect(ai.calls.replies).toBe(0);
    await ask("Tea?");
    click("Allow Cloud AI Predictions");
    const dialog = within(screen.getByRole("dialog"));
    expect(
      dialog.getByText(
        /the question, the part of the day \(such as evening\), up to three recent utterances, up to five relevant approved phrases, and up to three previously selected replies/,
      ),
    ).toBeVisible();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(await preferences.get()).toEqual(before);
    expect(ai.calls.replies).toBe(1);

    click("Allow Cloud AI Predictions");
    ai.failWith = null;
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Allow cloud text predictions",
      }),
    );
    await flush();
    expect(await preferences.get()).toEqual({
      ...before,
      privacyMode: "smartHybrid",
      consent: { cloudText: true, cloudAudio },
    });
    expect(ai.calls).toEqual({ replies: 2, abbreviation: 0, transcribe: 0 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      row().queryByRole("button", { name: "Allow Cloud AI Predictions" }),
    ).toBeNull();
    expect(speech.spoken).toEqual(["I need help."]);
  },
);

it.each<[AIErrorKind, string, string]>([
  ["network", "No internet connection. Saved phrases and on-device replies still work.", "Retry"],
  ["cloud-unavailable", "Cloud AI isn't set up for this device yet. On-device replies and saved phrases still work.", "Retry"],
  ["consent-required", "Permission required", "Allow Cloud AI Predictions"],
  ["invalid-output", "Something went wrong.", "Retry"],
])(
  "keeps local choices after %s and offers recovery",
  async (failWith, message, recovery) => {
    const { ask, ai, speech } = await home(new FakeAIService({ failWith }));
    await ask("Do you need help?");
    expect(row().getByText(message)).toBeVisible();
    expect(row().getByText("Saved phrase")).toBeVisible();
    expect(replyButton(recovery)).toBeVisible();
    if (recovery === "Retry") {
      ai.failWith = null;
      click("Retry");
      await flush();
      expect(row().getByText("Result available")).toBeVisible();
    }
    expect(speech.spoken).toEqual([]);
  },
);

it("waits for a manual request on unaddressed speech, respects disabled history and opens the phrase library for more options", async () => {
  const { ask, ai, speech, selectedResponses } = await home(
    new FakeAIService({ replies: [] }),
    { historyEnabled: false },
  );
  const read = vi.spyOn(selectedResponses, "topRelevant");
  await ask("Would you like help?", false);
  expect(ai.calls.replies).toBe(0);
  click("Reply to last question");
  await flush();
  expect(ai.calls.replies).toBe(1);
  expect(read).not.toHaveBeenCalled();
  expect(
    row().getAllByRole("button", {
      name: /(?:Device AI|Cloud AI|Saved phrase|Selected history)$/,
    }),
  ).toHaveLength(1);
  click("I need help. Saved phrase");
  await flush();
  expect(speech.spoken).toEqual(["I need help."]);
  expect(await selectedResponses.topRelevant("", 4)).toEqual([]);
  click("More options");
  expect(screen.getByRole("heading", { name: "Phrase Library" })).toBeVisible();
});

it("keeps all replies, consent and navigation reachable within four gaze targets", async () => {
  const { ask, selection, ai } = await home(new FakeAIService(), {
    inputMethod: "gaze",
  });
  function choose(label: string) {
    const targets = selection.getTargets();
    expect(targets.length).toBeLessThanOrEqual(4);
    expect(screen.getAllByRole("button")).toHaveLength(targets.length);
    const target = targets.find((item) => item.label === label)!;
    act(() => {
      selection.focus(target.id);
      expect(selection.confirm("gaze")).toBe(true);
    });
  }
  await ask("Tea?");
  await flush();
  expect(row().getByText(ai.replies[0]!)).toBeVisible();
  choose("Next reply page");
  expect(row().getByText(ai.replies[3]!)).toBeVisible();
  while (row().queryByRole("button", { name: "Next reply page" }))
    choose("Next reply page");
  choose("First reply page");
  act(() => ai.setStatus("unavailable"));
  // The helper's cloud choice comes after the patient's answers, still within reach.
  expect(row().queryByRole("button", { name: "Allow Cloud AI Predictions" })).toBeNull();
  while (!row().queryByRole("button", { name: "Allow Cloud AI Predictions" }))
    choose("Next reply page");
  choose("Allow Cloud AI Predictions");
  choose("Cancel");
  choose("Conversation");
  expect(screen.getByRole("region", { name: "Conversation" })).toBeVisible();
});

it("cancels a dwell on a reply when its listening session is cleared", async () => {
  vi.useFakeTimers();
  const { ask, conversation, selection, speech } = await home();
  await ask("Tea?");
  act(() => selection.beginDwell(800, "pointer", "replies/suggestion-0"));
  act(() => conversation.clear());
  expect(row().getByText("No question yet")).toBeVisible();
  expect(selection.getState().dwellTargetId).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(800));
  expect(speech.spoken).toEqual([]);
});

it("generates with the saved phrases when local history cannot be read", async () => {
  const { ask, selectedResponses, ai } = await home();
  vi.spyOn(selectedResponses, "topRelevant").mockRejectedValueOnce(
    new Error("Unavailable"),
  );
  const generate = vi.spyOn(ai, "generateReplies");
  await ask("Need help?");
  expect(generate.mock.calls[0]?.[0]).toMatchObject({
    phrases: expect.arrayContaining(["I need help."]),
    selectedHistory: [],
  });
  expect(row().getByText("Result available")).toBeVisible();
});

it("lets a helper enter and correct a question without speaking or learning an unselected reply", async () => {
  const { ai, speech, selectedResponses } = await home();
  click("Enter a question");
  fireEvent.change(screen.getByLabelText("Question from family"), {
    target: { value: "Would you like tea?" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Get replies" }));
  await flush();
  expect(ai.calls.replies).toBe(1);
  expect(
    row().getByRole("button", { name: "Yes, please. Device AI" }),
  ).toBeVisible();
  click("Correct question");
  fireEvent.change(screen.getByLabelText("Question from family"), {
    target: { value: "Would you prefer water?" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Get replies" }));
  await flush();
  expect(ai.calls.replies).toBe(2);
  expect(row().getByText("Would you prefer water?")).toBeVisible();
  click("Different replies");
  await flush();
  expect(ai.calls.replies).toBe(3);
  expect(speech.spoken).toEqual([]);
  expect(await selectedResponses.topRelevant("", 10)).toEqual([]);
});

it("shows recovery when AI hangs, ignores late replies, and generates on retry", async () => {
  vi.useFakeTimers();
  const { ask, ai } = await home();
  let finish!: (result: AIResult) => void;
  const generate = vi.spyOn(ai, "generateReplies").mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await ask("Would you like tea?");
  await act(() => vi.advanceTimersByTimeAsync(30000));
  expect(row().getByText(/AI replies took too long/)).toBeVisible();
  expect(generate.mock.calls[0]?.[1]?.aborted).toBe(true);
  await act(async () =>
    finish({
      suggestions: ["Late stale reply"],
      inferenceSource: "ON_DEVICE",
      latencyMs: 31000,
    }),
  );
  expect(row().queryByText("Late stale reply")).toBeNull();
  click("Retry");
  await flush();
  expect(
    row().getByRole("button", { name: "Yes, please. Device AI" }),
  ).toBeVisible();
});

it("bounds a stalled history read as part of the whole reply request", async () => {
  vi.useFakeTimers();
  const { ask, selectedResponses, ai } = await home();
  vi.spyOn(selectedResponses, "topRelevant").mockImplementationOnce(() => new Promise(() => {}));
  await ask("Tea or water?");
  await act(() => vi.advanceTimersByTimeAsync(30000));
  expect(row().getByText(/AI replies took too long/)).toBeVisible();
  expect(ai.calls.replies).toBe(0);
});

it("offers Yes, No, One moment and Say that again while replies load, speaking only on selection", async () => {
  vi.useFakeTimers();
  const ai = new FakeAIService({ replies: ["Tea, please."], delayMs: 500 });
  const { ask, speech, selectedResponses } = await home(ai);
  const record = vi.spyOn(selectedResponses, "record");
  await ask("Would you like tea?");

  expect(row().getByText("Generating replies…")).toBeVisible();
  expect(replyButton("Yes.")).toBeVisible();
  expect(replyButton("No.")).toBeVisible();
  expect(speech.spoken).toEqual([]);

  click("One moment, please.");
  await flush();
  expect(speech.spoken).toEqual(["One moment, please."]);
  expect(record).toHaveBeenLastCalledWith("One moment, please.", undefined);

  click("Please say that again.");
  await flush();
  expect(record).toHaveBeenLastCalledWith("Please say that again.", undefined);

  click("Yes.");
  await flush();
  expect(speech.spoken).toEqual(["One moment, please.", "Please say that again.", "Yes."]);
  expect(record).toHaveBeenLastCalledWith("Yes.", "Would you like tea?");
});

it("does not repeat a quick answer the AI already offered", async () => {
  const ai = new FakeAIService({ replies: ["Yes."] });
  const { ask } = await home(ai);
  await ask("Are you warm enough?");
  await flush();
  expect(replyButton(/^Yes\. Device AI/)).toBeVisible();
  expect(row().queryByRole("button", { name: "Yes." })).toBeNull();
});
