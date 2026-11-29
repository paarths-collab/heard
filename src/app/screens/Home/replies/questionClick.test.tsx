import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { homeButton } from "../../../layout/testNavigation";
import { renderScreen } from "../../../layout/testScreen";

it("submits a typed question with one click, even right after typing", async () => {
  const { selection } = await renderScreen("/?panel=replies");
  selection.setCooldownMs(600); // the real post-selection lockout
  await act(async () => fireEvent.click(homeButton("Enter a question")));
  await new Promise((resolve) => setTimeout(resolve, 650));
  const field = screen.getByRole("textbox");
  await act(async () => fireEvent.click(field)); // clicking into the box is not a selection
  fireEvent.change(field, { target: { value: "Would you like some tea?" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Get replies" })));
  expect(screen.getByText("Would you like some tea?")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Get replies" })).toBeNull();
});
