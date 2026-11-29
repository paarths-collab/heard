import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderScreen } from "../../layout/testScreen";

it.each([
  ["conversation", "Conversation", "Start conversation"],
  ["rest", "Resting", "Wake up"],
  ["speech", "Speech controls", "Repeat last"],
])("opens the %s section directly from a link", async (panel, region, button) => {
  await renderScreen(`/?panel=${panel}`);
  expect(screen.getByRole("region", { name: region })).toBeVisible();
  expect(screen.getByRole("button", { name: button })).toBeVisible();
});

it("ignores an unknown section and shows the board", async () => {
  await renderScreen("/?panel=nonsense");
  expect(screen.getByRole("button", { name: "I need help." })).toBeVisible();
});

it("never starts the microphone from a link", async () => {
  const { ListeningSession } = await import("../../../listening/ListeningSession");
  const start = (await import("vitest")).vi.spyOn(ListeningSession.prototype, "start");
  await renderScreen("/?panel=conversation&listen=1");
  expect(screen.getByRole("region", { name: "Conversation" })).toBeVisible();
  expect(start).not.toHaveBeenCalled();
  start.mockRestore();
});
