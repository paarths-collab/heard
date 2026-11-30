import { readFileSync } from "node:fs";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderScreen } from "../../layout/testScreen";

const hex = readFileSync("public/firmware/heard-switch.hex", "utf8");
afterEach(() => vi.unstubAllGlobals());

it("runs the real firmware, and its SELECT button selects and speaks a scanned tile", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(hex)));
  const { speech } = await renderScreen("/hardware-lab");
  expect(screen.getByRole("heading", { name: "Hardware Lab" })).toBeVisible();
  await vi.waitFor(() => expect(screen.getByText(/HELLO HEARD 1/)).toBeVisible(), { timeout: 10000 });
  expect(screen.getByText("Firmware running on this device")).toBeVisible();
  expect(screen.getByText("No physical Arduino connected.")).toBeVisible();

  const select = screen.getByRole("button", { name: /SELECT/ });
  act(() => {
    fireEvent.pointerDown(select, { pointerId: 1 });
  });
  // The firmware's own debounced SELECT line appears in the serial monitor.
  await vi.waitFor(
    () => expect(screen.getByText((_, element) => element?.tagName === "LI" && / s SELECT$/.test(element.textContent ?? ""))).toBeVisible(),
    { timeout: 10000 },
  );
  act(() => {
    fireEvent.pointerUp(select, { pointerId: 1 });
  });
  await vi.waitFor(() => expect(screen.getByText(/^Selected:/)).toBeVisible(), { timeout: 10000 });
  expect(speech.spoken).toHaveLength(1);
}, 30000);

it("keeps the emulator's keys separate from lab navigation and releases them on blur", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(hex)));
  const { selection } = await renderScreen("/hardware-lab", { inputMethod: "switch" });
  await vi.waitFor(() => expect(screen.getByText(/HELLO HEARD 1/)).toBeVisible());

  const help = screen.getByRole("button", { name: /HELP Hold for one second/ });
  fireEvent.keyDown(help, { key: " " });
  expect(help).toHaveAttribute("aria-pressed", "true");
  expect(selection.getState().level).toBe("section");
  fireEvent.blur(window);
  expect(help).toHaveAttribute("aria-pressed", "false");

  fireEvent.keyDown(window, { key: " " });
  expect(selection.getState().focusedTargetId).toBe("hardware-lab-exit-tile");
  fireEvent.keyDown(window, { key: " " });
  expect(await screen.findByRole("heading", { name: "Arduino switch" })).toBeVisible();
});

it("reports a missing firmware file", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("Not found", { status: 404 })));
  await renderScreen("/hardware-lab");
  expect(await screen.findByText(/Could not load the firmware file/)).toBeVisible();
});
