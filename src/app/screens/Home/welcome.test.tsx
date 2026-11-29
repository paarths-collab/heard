import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it } from "vitest";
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

it("runs a demo conversation: the question appears with replies, and nothing is spoken", async () => {
  const { speech } = await firstVisit();
  await choose("Try a demo conversation");
  expect(screen.getByText(DEMO_QUESTION)).toBeVisible();
  // Replies are paged to fit large tiles; the quick answers are among them.
  for (let page = 0; page < 6 && !screen.queryByRole("button", { name: "Yes." }); page++)
    await choose(screen.queryByRole("button", { name: "First reply page" }) ? "First reply page" : "Next reply page");
  expect(screen.getByRole("button", { name: "Yes." })).toBeVisible();
  expect(speech.spoken).toEqual([]);
});

it("explains how Heard works and returns", async () => {
  await firstVisit();
  await choose("How Heard works");
  expect(screen.getByText("Nothing is said until you choose it.")).toBeVisible();
  await choose("Back");
  expect(screen.getByRole("heading", { name: "Welcome to Heard" })).toBeVisible();
});
