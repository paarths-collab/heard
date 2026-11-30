import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderScreen } from "../../layout/testScreen";

it.each([
  ["conversation", "Conversation", "Start conversation"],
  ["rest", "Resting", "Wake up"],
  ["speech", "Speech controls", "Repeat last"],
  ["welcome", "Welcome to Heard", "Try a demo conversation"],
  ["about", "How Heard works", "Try a demo conversation"],
])("opens the %s section directly from a link", async (panel, region, button) => {
  await renderScreen(`/?panel=${panel}`);
  expect(screen.getByRole("region", { name: region })).toBeVisible();
  expect(screen.getByRole("button", { name: button })).toBeVisible();
});

it("opening the demo chooser directly starts no question, speech or microphone", async () => {
  const { conversation, speech, ai } = await renderScreen("/?panel=welcome&listen=1");
  expect(screen.getByRole("button", { name: "Try a demo conversation" })).toBeVisible();
  expect(screen.getByRole("status", { name: "Listening status" })).toHaveTextContent("Listening off");
  expect(conversation.getState().recent).toEqual([]);
  expect(speech.spoken).toEqual([]);
  expect(ai.calls).toEqual({ replies: 0, abbreviation: 0, transcribe: 0 });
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

it("opens the real microphone setup from a link without recording or enabling cloud consent", async () => {
  const { selection, preferences, ai } = await renderScreen("/?panel=microphone-setup");
  expect(screen.getByRole("region", { name: "Set up the microphone" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Test microphone" })).toBeVisible();
  expect(selection.getTargets()).toHaveLength(4);
  expect((await preferences.get()).consent.cloudAudio).toBe(false);
  expect(ai.calls.transcribe).toBe(0);
  expect(screen.getByRole("status", { name: "Listening status" })).toHaveTextContent("Listening off");
});
