import { act, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderScreen } from "../../layout/testScreen";

it("shows the context memory and the size of the full memory, without speaking", async () => {
  const { selectedResponses, preferences, events, speech } = await renderScreen(
    "/settings?section=What+Heard+remembers",
  );
  expect(await screen.findByText(/Nothing yet/)).toBeVisible();

  await selectedResponses.record("Tea, no sugar.", "Would you like tea?");
  await selectedResponses.record("Tea, no sugar.", "More tea?");
  await preferences.update({
    communicationProfile: {
      style: "default",
      shareWithCloud: false,
      notes: [{ id: "1", kind: "routine", cues: "music", text: "I enjoy quiet music in the evening." }],
    },
  });
  await act(async () => events.emit({ type: "phrase-spoken", origin: "saved-phrase" }));

  expect(await screen.findByText("Often chooses: “Tea, no sugar.” (2 times)")).toBeVisible();
  expect(screen.getByText("Routine: I enjoy quiet music in the evening.")).toBeVisible();
  expect(screen.getByText(/1 chosen reply · 1 confirmed note/)).toBeVisible();
  expect(screen.getByText(/Cloud and hybrid AI can use it only if you allow both cloud text and personalization sharing/)).toBeVisible();
  expect(speech.spoken).toEqual([]);
});
