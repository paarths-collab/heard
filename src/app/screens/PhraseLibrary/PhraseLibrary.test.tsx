import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { NewPhrase } from "../../../contracts";
import { homeButton } from "../../layout/testNavigation";
import { renderScreen } from "../../layout/testScreen";

const seed: NewPhrase[] = Array.from({ length: 6 }, (_, i) => ({
  text: "Daily phrase " + (i + 1),
  category: "daily",
  pinned: false,
  displayOrder: i,
}));

it("browses every category and phrase through bounded panels and repeats the selected phrase on Home", async () => {
  const { speech, selectedResponses, ai, phrases } = await renderScreen(
    "/",
    {},
    seed,
  );
  const choose = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.click(homeButton("Phrase Library"));
  await act(async () => {});
  choose("Daily Needs");
  expect(screen.getAllByRole("button", { name: /Daily phrase/ })).toHaveLength(
    2,
  );
  choose("More options");
  expect(screen.getByRole("button", { name: "Daily phrase 4" })).toBeVisible();
  choose("Page controls");
  expect(screen.getByRole("button", { name: "Previous" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  choose("Next");
  expect(screen.getByText("Page 2 of 2")).toBeVisible();
  choose("Page controls");
  expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  choose("Back to phrases");
  expect(speech.spoken).toEqual([]);
  choose("Daily phrase 6");
  await act(async () => {});
  expect(await selectedResponses.topRelevant("", 10)).toMatchObject([
    { text: "Daily phrase 6", count: 1 },
  ]);
  choose("Page controls");
  choose("Previous");
  choose("Page controls");
  choose("Next");
  await act(async () => {
    for (const phrase of phrases.list().slice(4))
      await phrases.remove(phrase.id);
  });
  expect(screen.getByRole("button", { name: "Daily phrase 1" })).toBeVisible();
  choose("Categories");
  choose("Home");
  await act(async () => {});
  fireEvent.click(homeButton("Repeat last"));
  await act(async () => {});
  expect(
    within(screen.getByRole("region", { name: "Speaking display" })).getByText(
      "Daily phrase 6",
    ),
  ).toBeVisible();
  expect(speech.spoken).toEqual(["Daily phrase 6", "Daily phrase 6"]);
  expect(ai.calls).toEqual({ replies: 0, abbreviation: 0, transcribe: 0 });
});

it("reaches every phrase, page, category and Home through four-target gaze panels", async () => {
  const { gazeAt, speech } = await renderScreen(
    "/phrases",
    { inputMethod: "gaze" },
    seed,
  );
  gazeAt("More options");
  gazeAt("Custom");
  expect(screen.getByText("No saved phrases")).toBeVisible();
  gazeAt("Categories");
  gazeAt("Daily Needs");
  gazeAt("More options");
  gazeAt("Daily phrase 4");
  gazeAt("Page controls");
  gazeAt("Next");
  gazeAt("Daily phrase 6");
  await act(async () => {});
  gazeAt("Page controls");
  gazeAt("Previous");
  expect(screen.getByText("Page 1 of 2")).toBeVisible();
  gazeAt("Page controls");
  gazeAt("Categories");
  gazeAt("Home");
  await act(async () => {});
  expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  expect(speech.spoken).toEqual(["Daily phrase 4", "Daily phrase 6"]);
});

it("lets a helper return from Keyboard and Phrase Library while gaze remains active", async () => {
  const { preferences, speech } = await renderScreen("/keyboard", { inputMethod: "gaze" });
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Letters");
  click("Back");
  click("Message controls");
  click("Actions");
  click("Phrases");
  expect(screen.getByRole("heading", { level: 1, name: "Phrase Library" })).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Home" }));
  expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  expect((await preferences.get()).inputMethod).toBe("gaze");
  expect(speech.spoken).toEqual([]);
});

it("can select a repository phrase when the browser reports offline", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    const { speech, ai } = await renderScreen("/phrases", {}, seed);
    fireEvent.click(screen.getByRole("button", { name: "Daily Needs" }));
    fireEvent.click(screen.getByRole("button", { name: "Daily phrase 1" }));
    await act(async () => {});
    expect(speech.spoken).toEqual(["Daily phrase 1"]);
    expect(ai.calls).toEqual({ replies: 0, abbreviation: 0, transcribe: 0 });
  } finally {
    online.mockRestore();
  }
});
