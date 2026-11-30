import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SelectionController } from "../../../accessibility/controller/SelectionController";
import {
  DEFAULT_PREFERENCES,
  type AppEvent,
  type LocalPreferences,
} from "../../../contracts";
import {
  FakeAIService,
  FakeSpeechService,
  InMemoryEvaluationRepo,
  InMemoryPhraseRepo,
  InMemoryPreferencesRepo,
  InMemorySelectedResponsesRepo,
  SimpleEventBus,
} from "../../../contracts/fakes";
import { ServicesProvider } from "../../services/ServicesProvider";
import Keyboard from "./index";
import { keyboardNavigator } from "./testNavigation";
let showRow: (name: string) => void;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function setup(
  prefs: Partial<LocalPreferences> = {},
  phrases = new InMemoryPhraseRepo(),
) {
  const selection = new SelectionController();
  const speech = new FakeSpeechService();
  const history = new InMemorySelectedResponsesRepo();
  const events = new SimpleEventBus();
  const log: AppEvent[] = [];
  events.subscribe((event) => log.push(event));
  const ai = new FakeAIService();
  const expand = vi.spyOn(ai, "expandAbbreviation");
  const services = {
    selection,
    speech,
    selectedResponses: history,
    events,
    ai,
    phrases,
    preferences: new InMemoryPreferencesRepo({ ...prefs, scanIntervalMs: 800 }),
    evaluation: new InMemoryEvaluationRepo(),
  };
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={["/keyboard"]}>
        <ServicesProvider services={services}>
          <Routes>
            <Route path="/keyboard" element={<Keyboard />} />
            <Route
              path="*"
              element={<Link to="/keyboard">Return to keyboard</Link>}
            />
          </Routes>
        </ServicesProvider>
      </MemoryRouter>
    </StrictMode>,
  );
  await act(async () => {});

  function press() {
    fireEvent.keyDown(window, { key: "Enter" });
    act(() => vi.advanceTimersByTime(600));
  }
  // Wait for the real adapter's highlight. The test never moves the controller's focus.
  function scanOne(label: string, level: "section" | "target" = "target") {
    for (let step = 0; step < 12; step++) {
      const state = selection.getState();
      const focused =
        level === "section"
          ? selection.getSections().find((s) => s.id === state.activeSectionId)
          : selection.getTargets().find((t) => t.id === state.focusedTargetId);
      if (state.level === level && focused?.label === label) {
        press();
        return;
      }
      act(() => vi.advanceTimersByTime(800));
    }
    throw new Error(`Scan never reached ${level} ${label}`);
  }
  const navigation = keyboardNavigator((label) => {
    if (prefs.inputMethod === "switch") scanOne(label);
    else {
      fireEvent.click(screen.getByRole("button", { name: label }));
      act(() => vi.advanceTimersByTime(600));
    }
  });
  showRow = navigation.row;
  const click = navigation.choose;
  function scan(label: string, level: "section" | "target" = "target") {
    if (level === "section") navigation.row(label);
    else navigation.choose(label);
  }
  return {
    selection,
    speech,
    history,
    log,
    expand,
    scan,
    click,
    view,
    services,
  };
}

const draft = () => screen.getByRole("region", { name: "Composition" });
const row = (name: string) => {
  showRow(name);
  return within(screen.getByRole("region", { name }));
};

it.each([
  [true, 21],
  [false, 17],
] as const)(
  "types iwgtb by switch with compact=%s in %i typing selections",
  async (compact, typingSelections) => {
    const { scan, speech, log, history, expand } = await setup({
      inputMethod: "switch",
      fourTargetLayout: {
        ...DEFAULT_PREFERENCES.fourTargetLayout,
        switch: compact,
      },
    });
    for (const [group, subset, letter] of [
      ["H–N", "H–J", "I"],
      ["U–Z", "U–W", "W"],
      ["A–G", "G", "G"],
      ["O–T", "R–T", "T"],
      ["A–G", "A–C", "B"],
    ] as const) {
      scan("Letters", "section");
      scan(group);
      if (compact && subset !== letter) scan(subset);
      scan(letter);
    }
    expect(draft()).toHaveTextContent(/^iwgtb$/);
    expect(speech.spoken).toEqual([]);
    scan("Editing", "section");
    scan("Speak");
    await act(async () => {});
    expect(log).toEqual([
      { type: "message-completed", selections: typingSelections + 3 },
    ]);
    expect(speech.spoken).toEqual(["iwgtb"]);
    expect(await history.topRelevant("", 1)).toMatchObject([
      { text: "iwgtb", count: 1 },
    ]);
    expect(expand.mock.lastCall?.[0]).toBe("iwgtb");
    expect(
      row("Predictions").getByRole("button", {
        name: /I want to go to bed\. · (Device|Cloud) AI/,
      }),
    ).toBeVisible();
  },
);

it("resolves q1 through switch scanning and learns only when Speak is confirmed", async () => {
  const { scan, speech, history, log } = await setup({ inputMethod: "switch" });
  scan("Letters", "section");
  scan("O–T");
  scan("O–Q");
  scan("Q");
  scan("Editing", "section");
  scan("Numbers");
  scan("0–2");
  scan("1");
  expect(draft()).toHaveTextContent(/^q1$/);
  const phrase = "I want to go to the washroom.";
  expect(screen.getByRole("button", { name: "q1 · " + phrase })).toBeVisible();
  scan("q1 · " + phrase);
  expect(draft()).toHaveTextContent(phrase);
  expect(speech.spoken).toEqual([]);
  expect(await history.topRelevant("", 5)).toEqual([]);
  scan("Editing", "section");
  scan("Speak");
  await act(async () => {});
  expect(speech.spoken).toEqual([phrase]);
  expect(await history.topRelevant("", 1)).toMatchObject([{ text: phrase }]);
  expect(log).toEqual([{ type: "message-completed", selections: 15 }]);
});

it("shows four prediction slots, ranks local initials, pages results and completes a word in context", async () => {
  const phrases = new InMemoryPhraseRepo(
    ["I bake", "I care", "I dream", "I eat", "I walk"].map(
      (text, displayOrder) => ({
        text,
        displayOrder,
        category: "daily",
        pinned: false,
      }),
    ),
  );
  const { click, speech, expand } = await setup({}, phrases);
  expect(
    row("Predictions").getAllByRole("button", { name: "No suggestion" }),
  ).toHaveLength(3);
  click("H–N");
  click("I");
  expect(row("Predictions").getAllByRole("button")[0]).toHaveAccessibleName(
    "I bake",
  );
  click("More Suggestions");
  expect(row("Predictions").getAllByRole("button")[0]).toHaveAccessibleName(
    "I walk",
  );
  click("More Suggestions");
  click("Space");
  expect(row("Predictions").getAllByRole("button")[0]).toHaveAccessibleName(
    "bake",
  );
  click("A–G");
  click("B");
  click("bake");
  expect(draft()).toHaveTextContent(/^i bake$/);
  expect(speech.spoken).toEqual([]);
  expect(expand).not.toHaveBeenCalled();
});

it("preserves draft and selection count across both routes and supports Delete and Clear", async () => {
  const { click, log, selection } = await setup();
  click("A–G");
  click("G");
  click("Phrases");
  expect(selection.getTargets()).toHaveLength(0);
  fireEvent.click(screen.getByRole("link"));
  await act(async () => {});
  expect(draft()).toHaveTextContent(/^g$/);
  click("Home");
  fireEvent.click(screen.getByRole("link"));
  await act(async () => {});
  click("Numbers");
  click("9");
  click("Delete");
  click("Speak");
  await act(async () => {});
  expect(log).toEqual([{ type: "message-completed", selections: 18 }]);
  click("Clear");
  expect(draft()).toHaveTextContent("Your message");
  showRow("Editing");
  expect(screen.getByRole("button", { name: "Speak" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

it("keeps gaze to four targets, handles Back at either letter depth and types singletons directly", async () => {
  const { selection } = await setup({
    inputMethod: "gaze",
    fourTargetLayout: { ...DEFAULT_PREFERENCES.fourTargetLayout, gaze: false },
  });
  function gaze(label: string) {
    expect(screen.getAllByRole("button").length).toBeLessThanOrEqual(4);
    const target = selection.getTargets().find((t) => t.label === label)!;
    act(() => {
      selection.beginDwell(1000, "gaze", target.id);
      vi.advanceTimersByTime(1600);
    });
  }
  gaze("Predictions");
  gaze("Back");
  gaze("Letters");
  gaze("Back");
  gaze("Numbers");
  gaze("More options");
  gaze("Back");
  expect(draft()).toHaveTextContent(/^Your message$/);
  gaze("Letters");
  gaze("H–N");
  gaze("K–M");
  gaze("Back");
  gaze("Back");
  gaze("Letters");
  gaze("H–N");
  gaze("N");
  expect(draft()).toHaveTextContent(/^n$/);
  gaze("Numbers");
  gaze("More options");
  gaze("6–8");
  gaze("Back");
  expect(draft()).toHaveTextContent(/^n$/);
  gaze("Numbers");
  gaze("3–5");
  gaze("4");
  expect(draft()).toHaveTextContent(/^n4$/);
});

it.each([true, false])(
  "scans every registered keyboard target in compact=%s",
  async (compact) => {
    const { scan, selection, view } = await setup({
      inputMethod: "switch",
      fourTargetLayout: {
        ...DEFAULT_PREFERENCES.fourTargetLayout,
        switch: compact,
      },
    });
    function scanAll() {
      const id = selection.getState().activeSectionId!;
      const all = selection.getTargets(id).map((t) => t.id);
      expect(all.length).toBeGreaterThan(0);
      const seen = new Set<string>();
      for (let step = 0; step <= all.length; step++) {
        const focused = selection.getState().focusedTargetId;
        if (focused) seen.add(focused);
        act(() => vi.advanceTimersByTime(800));
      }
      expect(seen).toEqual(new Set(all));
    }
    function scanBack() {
      while (selection.getState().focusedTargetId !== null)
        act(() => vi.advanceTimersByTime(800));
      fireEvent.keyDown(window, { key: " " });
    }
    for (const name of ["Predictions", "Letters", "Editing", "Actions"]) {
      scan(name, "section");
      scanAll();
      scanBack();
    }
    for (const [group, subsets] of [
      ["A–G", ["A–C", "D–F"]],
      ["H–N", ["H–J", "K–M"]],
      ["O–T", ["O–Q", "R–T"]],
      ["U–Z", ["U–W", "X–Z"]],
    ] as const) {
      scan("Letters", "section");
      scan(group);
      scanAll();
      for (const subset of compact ? subsets : []) {
        scan(subset);
        scanAll();
        scan("Back");
      }
      scan("Back");
    }
    for (const digits of ["0–2", "3–5", "6–8"]) {
      scan("Editing", "section");
      scan("Numbers");
      scanAll();
      scan(digits);
      scanAll();
      scan("Back");
    }
    view.unmount();
    expect(selection.getSections()).toHaveLength(0);
    expect(selection.getTargets()).toHaveLength(0);
  },
);

it("retains the draft and effort on speech failure and counts only new selections after a successful retry", async () => {
  const { click, speech, history, log } = await setup({
    historyEnabled: false,
  });
  vi.spyOn(speech, "speak").mockRejectedValueOnce(new Error("No voice"));
  click("H–N");
  click("I");
  click("Speak");
  await act(async () => {});
  expect(screen.getByText(/Select Speak to retry/)).toBeVisible();
  expect(draft()).toHaveTextContent(/^i$/);
  expect(log).toEqual([]);
  click("Speak");
  await act(async () => {});
  click("Speak");
  await act(async () => {});
  expect(log).toEqual([
    { type: "message-completed", selections: 7 },
    { type: "message-completed", selections: 1 },
  ]);
  expect(await history.topRelevant("", 5)).toEqual([]);
});

it("adds a new word to local predictions after successful speech and keeps it across a route change", async () => {
  const { click, history } = await setup({}, new InMemoryPhraseRepo([]));
  click("A–G");
  click("A");
  click("Space");
  click("A–G");
  click("B");
  expect(
    row("Predictions").getAllByRole("button", { name: "No suggestion" }),
  ).toHaveLength(3);
  click("Speak");
  await act(async () => {});
  expect(await history.topRelevant("", 1)).toMatchObject([{ text: "a b" }]);
  click("Phrases");
  fireEvent.click(screen.getByRole("link"));
  await act(async () => {});
  click("Delete");
  expect(row("Predictions").getAllByRole("button")[0]).toHaveAccessibleName(
    "b",
  );
});

it("counts an abandoned switch row and excludes focus advances and disabled confirmations", async () => {
  const { scan, log } = await setup({ inputMethod: "switch" });
  scan("Predictions", "section");
  scan("No suggestion");
  // Four more intervals reach the adapter's Back position after all four slots.
  act(() => vi.advanceTimersByTime(3200));
  fireEvent.keyDown(window, { key: " " });
  scan("Letters", "section");
  scan("H–N");
  scan("N");
  scan("Editing", "section");
  scan("Speak");
  await act(async () => {});
  expect(log).toEqual([{ type: "message-completed", selections: 8 }]);
});

it("keeps selections made during playback for the next completed message", async () => {
  const { click, log, speech, history } = await setup();
  let finish!: () => void;
  vi.spyOn(speech, "speak").mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  click("A–G");
  click("A");
  click("Speak");
  click("Speak");
  click("A–G");
  click("B");
  expect(log).toEqual([]);
  await act(async () => finish());
  expect(log).toEqual([{ type: "message-completed", selections: 6 }]);
  expect(await history.topRelevant("", 1)).toMatchObject([{ text: "a" }]);
  click("Speak");
  await act(async () => {});
  expect(log.at(-1)).toEqual({ type: "message-completed", selections: 7 });
  expect(await history.topRelevant("ab", 5)).toEqual(
    expect.arrayContaining([expect.objectContaining({ text: "ab" })]),
  );
});
