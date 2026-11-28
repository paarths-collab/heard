import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../app/services/ServicesProvider";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { SelectionController } from "../controller/SelectionController";
import { SelectionDemo } from "./demo/SelectionDemo";
import { SelectableTile, useSection } from "./index";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("operates all three four-tile sections through the provider and releases registrations on unmount", async () => {
  const selection = new SelectionController();
  const preferences = new InMemoryPreferencesRepo({ inputMethod: "pointer" });
  const view = render(
    <StrictMode>
      <ServicesProvider services={{ selection, preferences }}>
        <SelectionDemo />
      </ServicesProvider>
    </StrictMode>,
  );
  await act(async () => {});
  const lastSelection = within(screen.getByRole("main")).getByRole("status");
  const regions = screen.getAllByRole("region");
  expect(regions).toHaveLength(3);
  for (const region of regions)
    expect(within(region).getAllByRole("button")).toHaveLength(4);

  const yes = screen.getByRole("button", { name: "Yes" });
  vi.spyOn(yes, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 120, 120),
  );
  fireEvent(
    yes,
    new MouseEvent("pointerover", { clientX: 10, clientY: 10, bubbles: true }),
  );
  act(() => vi.advanceTimersByTime(1500));
  expect(lastSelection).not.toHaveTextContent("Yes (pointer)");
  fireEvent(
    yes,
    new MouseEvent("pointermove", { clientX: 10, clientY: 10, bubbles: true }),
  );
  act(() => vi.advanceTimersByTime(1500));
  expect(lastSelection).toHaveTextContent("Yes (pointer)");

  act(() => vi.advanceTimersByTime(600));
  fireEvent.click(screen.getByRole("button", { name: "Use switch scanning" }));
  expect(lastSelection).toHaveTextContent("Use switch scanning (pointer)");
  act(() => vi.advanceTimersByTime(1500));
  expect(regions[0]).toHaveAttribute("data-focused", "true");
  fireEvent.keyDown(window, { key: " " });
  expect(yes).toHaveAttribute("data-focused", "true");
  fireEvent.keyDown(window, { key: " " });
  expect(lastSelection).toHaveTextContent("Yes (switch)");
  act(() => vi.advanceTimersByTime(6000));
  expect(screen.getByText("Back")).toBeVisible();
  fireEvent.keyDown(window, { key: "Enter" });
  expect(regions[0]).toHaveAttribute("data-focused", "true");
  view.unmount();
  expect(selection.getTargets()).toHaveLength(0);
  expect(selection.getSections()).toHaveLength(0);
});

it("cancels dwell when a tile's meaning changes and sends clicks only through confirm", async () => {
  const selection = new SelectionController();
  const activate = vi.fn();
  function Tile({ label }: { label: string }) {
    useSection({ id: "replies", label: "Replies" });
    return (
      <SelectableTile
        id="reply-1"
        sectionId="replies"
        label={label}
        onActivate={activate}
      />
    );
  }
  const show = (label: string) => (
    <ServicesProvider services={{ selection }}>
      <Tile label={label} />
    </ServicesProvider>
  );
  const view = render(show("Yes"));
  await act(async () => {});
  act(() => selection.beginDwell(1500, "pointer", "reply-1"));
  act(() => vi.advanceTimersByTime(1400));
  view.rerender(show("No"));
  act(() => vi.advanceTimersByTime(1500));
  expect(activate).not.toHaveBeenCalled();
  const confirm = vi.spyOn(selection, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByRole("button", { name: "No" }));
  expect(confirm).toHaveBeenCalledWith("pointer");
  expect(activate).not.toHaveBeenCalled();
});
