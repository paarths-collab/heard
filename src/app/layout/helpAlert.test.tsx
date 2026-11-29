import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { isHelpPhrase } from "../../contracts";
import { InMemoryHelpAlerts } from "../../contracts/fakes";
import { homeButton } from "./testNavigation";
import { renderScreen } from "./testScreen";

const notice = () =>
  screen
    .getAllByRole("status")
    .find((element) => element.hasAttribute("data-help"));

it("recognises help phrases without matching ordinary ones", () => {
  expect(isHelpPhrase("I need help.")).toBe(true);
  expect(isHelpPhrase("Help me, please")).toBe(true);
  expect(isHelpPhrase("Thank you for your help.")).toBe(false);
  expect(isHelpPhrase("Helpful")).toBe(false);
});

it("raises a family alert and speaks only when the help phrase is selected", async () => {
  const { alerts, speech } = await renderScreen("/");
  const raise = vi.spyOn(alerts, "raise");
  expect(notice()).toBeUndefined();

  fireEvent.click(homeButton("Thank you."));
  await act(async () => {});
  expect(raise).not.toHaveBeenCalled();

  fireEvent.click(homeButton("I need help."));
  await act(async () => {});
  expect(raise).toHaveBeenCalledTimes(1);
  expect(speech.spoken).toEqual(["Thank you.", "I need help."]);
  expect(notice()).toHaveTextContent("Help alert sent to family.");
  expect(notice()).toHaveAttribute("data-help", "active");

  await act(() => alerts.acknowledge());
  expect(notice()).toHaveTextContent("Family saw your help alert.");
});

it("still speaks help aloud when family alerts are unavailable", async () => {
  const { alerts, speech } = await renderScreen("/");
  vi.spyOn(alerts, "raise").mockRejectedValue(new Error("Sign in so family members can receive help alerts."));
  fireEvent.click(homeButton("I need help."));
  await act(async () => {});
  expect(speech.spoken).toEqual(["I need help."]);
  expect(screen.getByText("Sign in to alert family too.")).toBeVisible();
});

it("tells the person when a help alert did not reach family, and retries on the next help", async () => {
  const { alerts, speech } = await renderScreen("/");
  const raise = vi.spyOn(alerts, "raise").mockRejectedValueOnce(new Error("permission-denied"));
  fireEvent.click(homeButton("I need help."));
  await act(async () => {});
  expect(speech.spoken).toEqual(["I need help."]);
  expect(screen.getByText(/Help alert did not reach family\. Choose help again to retry\./)).toBeVisible();
  fireEvent.click(homeButton("I need help."));
  await act(async () => {});
  expect(raise).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/did not reach family/)).toBeNull();
  expect(notice()).toHaveTextContent("Help alert sent to family.");
});

it("marks an alert raised without a family connection as device-only", async () => {
  const alerts = new InMemoryHelpAlerts(false);
  let latest: unknown;
  alerts.watch((value) => (latest = value));
  await alerts.raise();
  expect(latest).toMatchObject({ status: "active", localOnly: true });
});

it("offers I'm OK now while an alert is open, cancelling it and saying so", async () => {
  const { alerts, speech } = await renderScreen("/");
  expect(screen.queryByRole("button", { name: "I'm OK now" })).toBeNull();
  fireEvent.click(homeButton("I need help."));
  await act(async () => {});
  // The help tile stays so help can be repeated; another essential makes room.
  expect(homeButton("I need help.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Please adjust my pillow." })).toBeNull();

  const resolve = vi.spyOn(alerts, "resolve");
  fireEvent.click(homeButton("I'm OK now"));
  await act(async () => {});
  expect(resolve).toHaveBeenCalledOnce();
  expect(speech.spoken).toEqual(["I need help.", "I'm OK now."]);
  expect(notice()).toBeUndefined();
  expect(homeButton("Please adjust my pillow.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "I'm OK now" })).toBeNull();
});

it("asks what help is needed after help, speaking only the chosen detail", async () => {
  const { alerts, speech } = await renderScreen("/");
  const raise = vi.spyOn(alerts, "raise");
  fireEvent.click(homeButton("I need help."));
  await act(async () => {});
  expect(screen.getByRole("heading", { name: "What do you need?" })).toBeVisible();
  expect(speech.spoken).toEqual(["I need help."]);

  fireEvent.click(screen.getByRole("button", { name: "I'm in pain." }));
  await act(async () => {});
  expect(speech.spoken).toEqual(["I need help.", "I'm in pain."]);
  // The detail is said aloud only; it does not raise or change the shared alert.
  expect(raise).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Home" }));
  await act(async () => {});
  expect(screen.getByRole("button", { name: "I'm OK now" })).toBeVisible();
});
