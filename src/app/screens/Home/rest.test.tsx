import { act, fireEvent, screen } from "@testing-library/react";
import { flushSync } from "react-dom";
import { afterEach, expect, it, vi } from "vitest";
import { homeButton } from "../../layout/testNavigation";
import { renderScreen } from "../../layout/testScreen";
import { WAKE_CHECK_MS } from "./index";

afterEach(() => vi.useRealTimers());
const button = (name: string) => screen.queryByRole("button", { name });
async function choose(name: string) {
  await act(async () => {
    // Controls pages its tiles to fit four gaze targets.
    for (let page = 0; page < 4 && !button(name); page++) {
      const more = button("More options");
      if (!more) break;
      flushSync(() => fireEvent.click(more));
    }
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

it("rests with only Wake up and help selectable, and wakes after a second confirmation", async () => {
  const { speech, selection, conversation } = await renderScreen("/");
  fireEvent.click(homeButton("Controls"));
  await choose("Rest");

  expect(selection.getTargets().map((target) => target.label)).toEqual([
    "Wake up",
    "I need help.",
  ]);
  expect(screen.getByText(/Only Wake up and help can be chosen/)).toBeVisible();

  // A new question does not interrupt rest.
  await act(async () => conversation.addUtterance("Would you like tea?", true));
  expect(button("Wake up")).toBeVisible();

  await choose("Wake up");
  await choose("Keep resting");
  expect(button("Wake up")).toBeVisible();

  await choose("Wake up");
  await choose("Yes, I'm ready");
  // Waking opens the question that arrived during rest.
  expect(screen.getByText("Would you like tea?")).toBeVisible();
  expect(speech.spoken).toEqual([]);
});

it("returns an unanswered wake check to rest", async () => {
  vi.useFakeTimers();
  await renderScreen("/");
  fireEvent.click(homeButton("Controls"));
  await choose("Rest");
  await choose("Wake up");
  expect(button("Yes, I'm ready")).toBeVisible();
  await act(() => vi.advanceTimersByTimeAsync(WAKE_CHECK_MS));
  expect(button("Yes, I'm ready")).toBeNull();
  expect(button("Wake up")).toBeVisible();
});

it("can still ask for help and cancel it while resting", async () => {
  const { speech } = await renderScreen("/");
  fireEvent.click(homeButton("Controls"));
  await choose("Rest");
  await choose("I need help.");
  expect(speech.spoken).toEqual(["I need help."]);
  await choose("I'm OK now");
  expect(speech.spoken).toEqual(["I need help.", "I'm OK now."]);
  expect(button("I'm OK now")).toBeNull();
  expect(button("Wake up")).toBeVisible();
});
