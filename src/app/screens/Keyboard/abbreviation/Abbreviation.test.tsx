import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SelectionController } from "../../../../accessibility/controller/SelectionController";
import { AIError, type AIResult } from "../../../../contracts";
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
import { ServicesProvider } from "../../../services/ServicesProvider";
import Keyboard from "..";
import { pointerKeyboard } from "../testNavigation";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function setup(saved: string[] = [], historyEnabled = true) {
  const selection = new SelectionController();
  selection.setCooldownMs(0);
  const ai = new FakeAIService();
  const expand = vi.spyOn(ai, "expandAbbreviation");
  const speech = new FakeSpeechService();
  const conversation = new InMemoryConversationStore();
  const selectedResponses = new InMemorySelectedResponsesRepo();
  await selectedResponses.record("Play piano.", "music");
  const phrases = new InMemoryPhraseRepo(
    saved.map((text, displayOrder) => ({
      text,
      displayOrder,
      category: "daily",
      pinned: false,
    })),
  );
  const view = render(
    <StrictMode>
      <MemoryRouter>
        <ServicesProvider
          services={{
            ai,
            speech,
            selection,
            conversation,
            selectedResponses,
            phrases,
            preferences: new InMemoryPreferencesRepo({ historyEnabled }),
            evaluation: new InMemoryEvaluationRepo(),
            events: new SimpleEventBus(),
          }}
        >
          <Keyboard />
        </ServicesProvider>
      </MemoryRouter>
    </StrictMode>,
  );
  await act(async () => {});
  return { expand, speech, conversation, selectedResponses, view };
}

function press(name: string | RegExp) {
  if (typeof name === "string") pointerKeyboard().choose(name);
  else fireEvent.click(screen.getByRole("button", { name }));
}

function type(letters: string) {
  for (const letter of letters.toUpperCase()) {
    press(letter);
  }
}

async function advance(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

const row = () => {
  pointerKeyboard().row("Predictions");
  return within(screen.getByRole("region", { name: "Predictions" }));
};
const draft = () => screen.getByRole("region", { name: "Composition" });
const noMatch = "No match. Add another letter or spell a word.";

it("debounces edits for 800 ms, aborts on edits and unmount, and discards late completions", async () => {
  const { expand, view } = await setup();
  const late = Promise.withResolvers<AIResult>();
  expand.mockReturnValueOnce(late.promise);
  type("i");
  await advance(1000);
  type("w");
  await advance(799);
  expect(expand).not.toHaveBeenCalled();
  type("g");
  await advance(799);
  expect(expand).not.toHaveBeenCalled();
  await advance(1);
  const first = expand.mock.calls[0]!;
  expect(first[0]).toBe("iwg");
  expect(first[2]?.aborted).toBe(false);
  press("Delete");
  expect(first[2]?.aborted).toBe(true);
  await act(async () =>
    late.resolve({
      inferenceSource: "IN_CLOUD",
      latencyMs: 50,
      suggestions: ["I will go."],
    }),
  );
  expect(row().queryByText("I will go.")).toBeNull();
  expect(screen.queryByText(noMatch)).toBeNull();
  await advance(800);
  expect(expand.mock.calls.map(([abbr]) => abbr)).toEqual(["iwg", "iw"]);
  type("g");
  expect(row().queryByText("I will go.")).toBeNull();
  expand.mockReturnValueOnce(new Promise(() => {}));
  await advance(800);
  const signal = expand.mock.lastCall?.[2];
  view.unmount();
  expect(signal?.aborted).toBe(true);
});

it("Predict merges with immediate local matches and pages four at a time without generating again", async () => {
  const { expand, conversation, speech, selectedResponses } = await setup([
    "I walk.",
    "I wave.",
    "I bake.",
    "I want green tea.",
    "Play music.",
  ]);
  type("iw");
  expect(
    row().getByRole("button", { name: "I walk. · Saved phrase" }),
  ).toBeVisible();
  expect(row().queryByText("I want green tea.")).toBeNull();
  conversation.addUtterance("Would you like some music?", true);
  expand.mockResolvedValueOnce({
    inferenceSource: "IN_CLOUD",
    latencyMs: 25,
    suggestions: ["I walk!", "I wait.", "I weep.", "I win."],
  });
  press("Predict");
  expect(expand).toHaveBeenCalledTimes(1);
  expect(expand.mock.calls[0]?.[1]).toEqual({
    language: "en",
    recentUtterances: ["Would you like some music?"],
    phrases: ["Play music."],
  });
  await act(async () => {});
  expect(
    row()
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label")),
  ).toEqual([
    "I walk. · Saved phrase",
    "I wave. · Saved phrase",
    "I wait. · Cloud AI",
    "More",
  ]);
  press("More");
  expect(
    screen.getByRole("button", { name: "I weep. · Cloud AI" }),
  ).toBeVisible();
  press("Back");
  press("More Suggestions");
  expect(row().getAllByRole("button")).toHaveLength(4);
  expect(
    row().getByRole("button", { name: "I win. · Cloud AI" }),
  ).toHaveTextContent("25 ms");
  press("More Suggestions");
  await advance(800);
  expect(expand).toHaveBeenCalledTimes(1);
  expect(speech.spoken).toEqual([]);
  expect(await selectedResponses.topRelevant("", 10)).toHaveLength(1);
  press("I wait. · Cloud AI");
  expect(draft()).toHaveTextContent(/^I wait\.$/);
  expect(speech.spoken).toEqual([]);
  press("Speak");
  await act(async () => {});
  expect(speech.spoken).toEqual(["I wait."]);
});

it("releases Predict for a retry when expansion stalls and ignores a late result", async () => {
  const { expand } = await setup();
  const late = Promise.withResolvers<AIResult>();
  expand.mockReturnValueOnce(late.promise);
  type("ty");
  await advance(800);
  await advance(30_000);
  expect(expand.mock.calls[0]?.[2]?.aborted).toBe(true);
  expect(screen.getByText(/Prediction took too long/)).toBeVisible();
  expand.mockResolvedValueOnce({
    inferenceSource: "ON_DEVICE",
    suggestions: ["Thank you."],
    latencyMs: 8,
  });
  press("Predict");
  await act(async () => {
    late.resolve({
      inferenceSource: "ON_DEVICE",
      suggestions: ["Tomorrow, yes."],
      latencyMs: 30_100,
    });
  });
  const predictions = row();
  expect(predictions.getByRole("button", { name: "Thank you. · Device AI" })).toBeVisible();
  expect(predictions.queryByText("Tomorrow, yes.")).toBeNull();
});

it("offers manual spelling and retry after no valid output and skips AI for words after spaces and codes", async () => {
  const { expand, conversation } = await setup([], false);
  conversation.addUtterance("Some music?", true);
  expand.mockRejectedValueOnce(new AIError("invalid-output"));
  type("ab");
  await advance(800);
  expect(expand.mock.calls[0]?.[1].phrases).toEqual([]);
  expect(screen.getByText(noMatch)).toBeVisible();
  expand.mockResolvedValueOnce({
    inferenceSource: "ON_DEVICE",
    suggestions: ["A break.", "Unrelated."],
    latencyMs: 8,
  });
  press("Predict");
  await act(async () => {});
  expect(
    row().getByRole("button", { name: "A break. · Device AI" }),
  ).toBeVisible();
  expect(row().queryByText("Unrelated.")).toBeNull();
  expect(screen.queryByText(noMatch)).toBeNull();
  type("c");
  await advance(800);
  expect(draft()).toHaveTextContent(/^abc$/);
  expect(screen.getByText(noMatch)).toBeVisible();
  press("Space");
  type("d");
  await advance(800);
  press("Clear");
  type("q");
  press("Numbers");
  press("0–2");
  press("1");
  await advance(800);
  expect(draft()).toHaveTextContent(/^q1$/);
  expect(expand.mock.calls.map(([abbr]) => abbr)).toEqual(["ab", "ab", "abc"]);
});

it("keeps a suggested sentence silent while correcting a single word", async () => {
  const { speech, expand } = await setup(["Can you call Mum?"]);
  type("cycm");
  press("Can you call Mum? · Saved phrase");
  press("Change a word");
  press("More words");
  press("4. Mum");
  for (const letter of "Dad") {
    press("Letters");
    type(letter);
  }
  press("Use word");
  expect(draft()).toHaveTextContent(/^Can you call Dad\?$/);
  expect(speech.spoken).toEqual([]);
  expect(expand).not.toHaveBeenCalled();
  press("Speak");
  await act(async () => {});
  expect(speech.spoken).toEqual(["Can you call Dad?"]);
});
