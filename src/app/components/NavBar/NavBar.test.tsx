import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderScreen } from "../../layout/testScreen";

it("links every page in pointer mode and marks the current one", async () => {
  await renderScreen("/");
  const nav = screen.getByRole("navigation", { name: "Pages" });
  expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await act(async () => fireEvent.click(within(nav).getByRole("link", { name: "Keyboard" })));
  expect(within(nav).getByRole("link", { name: "Keyboard" })).toHaveAttribute("aria-current", "page");
  for (const name of ["Phrases", "Settings", "Caregiver", "AI Dashboard", "Gaze Lab", "Hardware Lab"])
    expect(within(nav).getByRole("link", { name, hidden: true })).toBeInTheDocument();
});

it("stays out of the way in hands-free modes, which keep four large targets", async () => {
  for (const inputMethod of ["gaze", "head", "switch"] as const) {
    const { view } = await renderScreen("/", { inputMethod });
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
    view.unmount();
  }
});

it("reopens the demo from a later Home visit and closes the menu", async () => {
  await renderScreen("/");
  const nav = screen.getByRole("navigation", { name: "Pages" });
  const menu = within(nav).getByText("More", { selector: "summary" }).closest("details")!;
  fireEvent.click(within(nav).getByText("More", { selector: "summary" }));
  expect(menu.open).toBe(true);
  await act(async () =>
    fireEvent.click(within(nav).getByRole("link", { name: "Demo & how it works" })),
  );
  expect(await screen.findByRole("heading", { name: "Welcome to Heard" })).toBeVisible();
  expect(menu.open).toBe(false);
});
