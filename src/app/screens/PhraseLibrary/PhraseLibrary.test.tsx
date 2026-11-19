import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { NewPhrase } from "../../../contracts";
import { renderScreen } from "../../layout/testScreen";

const seed: NewPhrase[] = Array.from({ length: 6 }, (_, i) => ({
  text: "Daily phrase " + (i + 1),
  category: "daily",
  pinned: false,
  displayOrder: i,
}));

it("browses saved categories four phrases at a time and repeats the chosen library phrase on Home", async () => {
  const { speech, selectedResponses, ai, phrases } = await renderScreen(
    "/",
    {},
    seed,
  );
  fireEvent.click(screen.getByRole("button", { name: "Phrase Library" }));
  await act(async () => {});
  for (const name of ["Essentials", "Daily Needs", "Social", "Custom"])
    expect(screen.getByRole("region", { name })).toBeVisible();
  const daily = within(screen.getByRole("region", { name: "Daily Needs" }));
  expect(daily.getAllByRole("button", { name: /Daily phrase/ })).toHaveLength(
    4,
  );
  expect(daily.getByRole("button", { name: "Previous" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  fireEvent.click(daily.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Page 2 of 2")).toBeVisible();
  expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  expect(speech.spoken).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Daily phrase 6" }));
  await act(async () => {});
  expect(await selectedResponses.topRelevant("", 10)).toMatchObject([
    { text: "Daily phrase 6", count: 1 },
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await act(async () => {
    for (const phrase of phrases.list().slice(4))
      await phrases.remove(phrase.id);
  });
  expect(screen.getByRole("button", { name: "Daily phrase 1" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Home" }));
  await act(async () => {});
  fireEvent.click(screen.getByRole("button", { name: "Repeat last" }));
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

it("can select a repository phrase when the browser reports offline", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    const { speech, ai } = await renderScreen("/phrases", {}, seed);
    fireEvent.click(screen.getByRole("button", { name: "Daily phrase 1" }));
    await act(async () => {});
    expect(speech.spoken).toEqual(["Daily phrase 1"]);
    expect(ai.calls).toEqual({ replies: 0, abbreviation: 0, transcribe: 0 });
  } finally {
    online.mockRestore();
  }
});
