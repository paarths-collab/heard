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
  expect(screen.getByText("The Hardware Lab emulator is acting as the switch.")).toBeVisible();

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
  await vi.waitFor(() => expect(screen.getByText(/Selected and spoken:/)).toBeVisible(), { timeout: 10000 });
  expect(speech.spoken).toHaveLength(1);
}, 30000);
