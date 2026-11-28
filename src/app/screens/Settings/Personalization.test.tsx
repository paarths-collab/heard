import { act, fireEvent, screen } from "@testing-library/react";
import { flushSync } from "react-dom";
import { expect, it } from "vitest";
import { renderScreen } from "../../layout/testScreen";

// Panels show at most four targets; page with "More options" to reach the rest.
async function choose(name: string) {
  await act(async () => {
    for (let page = 0; page < 8 && !screen.queryByRole("button", { name }); page++) {
      const more = screen.queryByRole("button", { name: "More options" });
      if (!more) break;
      flushSync(() => fireEvent.click(more));
    }
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

it("requires review and patient confirmation, supports forgetting, and never speaks a note", async () => {
  const { preferences, selection, speech } = await renderScreen(
    "/settings?section=Personalization",
  );
  await choose("Preferences and routines");
  await choose("Add a note");
  await choose("Preference");
  expect(selection.getTargets().map((t) => t.label)).toContain(
    "When is it relevant?",
  );
  expect(selection.getTargets().length).toBeLessThanOrEqual(4);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "tea water drink" },
  });
  await choose("Review next step");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "I prefer tea without sugar." },
  });
  await choose("Review next step");
  expect((await preferences.get()).communicationProfile).toBeUndefined();
  expect(screen.getByText("I prefer tea without sugar.")).toBeVisible();
  await choose("Remember this");
  expect((await preferences.get()).communicationProfile?.notes).toMatchObject([
    {
      text: "I prefer tea without sugar.",
      cues: "tea water drink",
      kind: "preference",
    },
  ]);
  expect(speech.spoken).toEqual([]);
  await choose("I prefer tea without sugar.");
  await choose("Forget note");
  await choose("Cancel");
  expect((await preferences.get()).communicationProfile?.notes).toHaveLength(1);
  await choose("Forget note");
  await choose("Confirm forget note");
  expect((await preferences.get()).communicationProfile?.notes).toEqual([]);
});

it("keeps a cancelled helper draft out of memory and supports an explicit reply style", async () => {
  const { preferences } = await renderScreen(
    "/settings?section=Personalization",
  );
  await choose("Reply style");
  await choose("Brief");
  expect((await preferences.get()).communicationProfile?.style).toBe("brief");
  await choose("Back");
  await choose("Preferences and routines");
  await choose("Add a note");
  await choose("Routine");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "evening" },
  });
  await choose("Review next step");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "I like quiet music." },
  });
  await choose("Review next step");
  await choose("Cancel");
  expect((await preferences.get()).communicationProfile?.notes).toEqual([]);
});

it("requires independent cloud-personalization permission and supports immediate revocation", async () => {
  const { preferences } = await renderScreen(
    "/settings?section=Personalization",
    {
      privacyMode: "cloudEnhanced",
      consent: { cloudText: true, cloudAudio: false },
    },
  );
  await choose("Personalization privacy");
  await choose("Share personalization with cloud AI");
  expect(
    (await preferences.get()).communicationProfile?.shareWithCloud,
  ).not.toBe(true);
  await choose("Cancel");
  await choose("Share personalization with cloud AI");
  await choose("Allow cloud personalization");
  expect((await preferences.get()).communicationProfile?.shareWithCloud).toBe(
    true,
  );
  await choose("Stop sharing personalization");
  expect((await preferences.get()).communicationProfile?.shareWithCloud).toBe(
    false,
  );
});

it("guides an optional get-to-know-me setup where only selected starters are remembered", async () => {
  const { preferences, selection, speech } = await renderScreen(
    "/settings?section=Personalization",
  );
  await choose("Get to know me");
  expect(selection.getTargets().length).toBeLessThanOrEqual(4);
  expect(screen.getByText(/Tea, please\./)).toBeVisible();
  await choose("Brief");
  expect((await preferences.get()).communicationProfile?.style).toBe("brief");

  expect(selection.getTargets().length).toBeLessThanOrEqual(4);
  await choose("I like tea without sugar.");
  await choose("Skip this");
  await choose("I enjoy quiet music in the evening.");
  await choose("Skip this");

  const profile = (await preferences.get()).communicationProfile!;
  expect(profile.notes.map((note) => [note.kind, note.text])).toEqual([
    ["preference", "I like tea without sugar."],
    ["routine", "I enjoy quiet music in the evening."],
  ]);
  expect(screen.getByText("I like tea without sugar.")).toBeVisible();
  await choose("Finish");
  expect(screen.getByText(/2\s+confirmed notes/)).toBeVisible();
  expect(speech.spoken).toEqual([]);

  // Running it again never offers a starter that is already remembered.
  await choose("Get to know me");
  await choose("Skip style");
  expect(screen.queryByRole("button", { name: "I like tea without sugar." })).toBeNull();
});
