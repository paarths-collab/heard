import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  FakeSelectionController,
  InMemoryPreferencesRepo,
} from "../../contracts/fakes";
import { useSection } from "../../accessibility/components";
import { ServicesProvider } from "../services/ServicesProvider";
import { StatePanel } from "./StatePanel";

it.each([
  ["ready", "Ready"],
  ["generating", "Generating replies…"],
  ["result", "Result available"],
  [
    "model-unavailable",
    "On-device AI isn't available in this browser. Saved communication still works.",
  ],
  ["network-unavailable", "No internet connection. Saved phrases and on-device replies still work."],
  ["cloud-unavailable", "Cloud AI isn't set up for this device yet. On-device replies and saved phrases still work."],
  ["permission-required", "Permission required"],
] as const)("announces the %s state", (state, message) => {
  render(<StatePanel state={state} />);
  expect(screen.getByRole("status")).toHaveTextContent(message);
});

it("registers Retry with the controller in the error state", async () => {
  const onRetry = vi.fn();
  const selection = new FakeSelectionController();
  function ErrorSection() {
    useSection({ id: "results", label: "Results" });
    return (
      <StatePanel
        state="error"
        message="Could not load replies."
        sectionId="results"
        onRetry={onRetry}
      />
    );
  }
  render(
    <ServicesProvider
      services={{ selection, preferences: new InMemoryPreferencesRepo() }}
    >
      <ErrorSection />
    </ServicesProvider>,
  );
  await act(async () => {});
  expect(screen.getByText("Could not load replies.")).toBeVisible();
  expect(selection.getTargets("results").map((target) => target.label)).toEqual(
    ["Retry"],
  );
  const retry = screen.getByRole("button", { name: "Retry" });
  vi.spyOn(selection, "confirm").mockReturnValueOnce(false);
  fireEvent.click(retry);
  expect(onRetry).not.toHaveBeenCalled();
  fireEvent.click(retry);
  expect(onRetry).toHaveBeenCalledOnce();
  selection.dispose();
});
