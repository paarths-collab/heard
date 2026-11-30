import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ListeningSession } from "../../../listening/ListeningSession";
import { renderScreen } from "../../layout/testScreen";
import { DEMO_QUESTION, WELCOME_KEY } from "./index";

async function firstVisit(inputMethod: "pointer" | "gaze" = "pointer") {
  window.localStorage.removeItem(WELCOME_KEY);
  return renderScreen("/", { inputMethod });
}
const choose = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

it("welcomes a first visit with four large choices that work hands-free", async () => {
  const { selection } = await firstVisit("gaze");
  expect(screen.getByRole("heading", { name: "Welcome to Heard" })).toBeVisible();
  expect(selection.getTargets().map((t) => t.label)).toEqual([
    "Start talking now",
    "Try a demo conversation",
    "Set up for a person",
    "How Heard works",
  ]);
});

it("starts talking straight away and does not welcome again", async () => {
  const { view } = await firstVisit();
  await choose("Start talking now");
  expect(screen.getByRole("button", { name: "I need help." })).toBeVisible();
  view.unmount();
  await renderScreen("/");
  expect(screen.queryByRole("heading", { name: "Welcome to Heard" })).toBeNull();
});

it("shows the sample question and speaks only the reply a person chooses", async () => {
  const { speech } = await firstVisit();
  await choose("Try a demo conversation");
  expect(screen.getByRole("heading", { name: "Demo conversation" })).toBeVisible();
  expect(screen.getByText(DEMO_QUESTION)).toBeVisible();
  expect(screen.getByRole("status", { name: "Listening status" })).toHaveTextContent("Listening off");
  // Replies are paged to fit large tiles; the quick answers are among them.
  for (let page = 0; page < 6 && !screen.queryByRole("button", { name: "Yes." }); page++)
    await choose(screen.queryByRole("button", { name: "First reply page" }) ? "First reply page" : "Next reply page");
  expect(screen.getByRole("button", { name: "Yes." })).toBeVisible();
  expect(speech.spoken).toEqual([]);
  await choose("Yes.");
  expect(speech.spoken).toEqual(["Yes."]);
});

it("explains how Heard works and returns", async () => {
  await firstVisit();
  await choose("How Heard works");
  expect(screen.getByText(/Nothing is said until you choose it/)).toBeVisible();
  await choose("Back");
  expect(screen.getByRole("heading", { name: "Welcome to Heard" })).toBeVisible();
});

it("replays the sample from the returning compact board with four registered targets", async () => {
  const { conversation, gazeAt, speech } = await renderScreen("/", { inputMethod: "gaze" });
  await act(async () => conversation.addUtterance("Earlier question.", true));
  gazeAt("Conversation");
  gazeAt("Home");
  gazeAt("More");
  gazeAt("More options");
  gazeAt("More options");
  gazeAt("Try a demo conversation");

  expect(conversation.getState().recent.map(({ text }) => text)).toEqual([DEMO_QUESTION]);
  expect(screen.getByRole("heading", { name: "Demo conversation" })).toBeVisible();
  expect(speech.spoken).toEqual([]);
  await act(async () => conversation.addUtterance(DEMO_QUESTION, true));
  expect(screen.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
});

it("disables the sample while a live conversation is listening", async () => {
  const active = vi.spyOn(ListeningSession.prototype, "active", "get").mockReturnValue(true);
  try {
    const { conversation, speech } = await renderScreen("/?panel=welcome");
    expect(screen.getByRole("button", { name: "Try a demo conversation" })).toHaveAttribute("aria-disabled", "true");
    await choose("Try a demo conversation");
    expect(conversation.getState().recent).toEqual([]);
    expect(speech.spoken).toEqual([]);
  } finally {
    active.mockRestore();
  }
});
