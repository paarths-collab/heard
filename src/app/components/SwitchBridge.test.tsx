import { act } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { switchHub } from "../../accessibility/serial/switchHub";
import { renderScreen } from "../layout/testScreen";

it("turns switch-box events into app actions", async () => {
  const { selection, speech, alerts } = await renderScreen("/", { inputMethod: "switch" });
  const raise = vi.spyOn(alerts, "raise");
  const move = vi.spyOn(selection, "moveFocus");
  const keys = vi.fn();
  window.addEventListener("keydown", keys, true);

  act(() => switchHub.emit("emulator", "SELECT"));
  expect(keys).toHaveBeenCalledWith(expect.objectContaining({ key: " " }));

  act(() => switchHub.emit("emulator", "NEXT"));
  expect(move).toHaveBeenCalledWith("next");

  // SELECT may already have picked a scanned tile; HELP is said last.
  const before = speech.spoken.length;
  await act(async () => switchHub.emit("emulator", "HELP"));
  expect(speech.spoken.slice(before)).toEqual(["I need help."]);
  expect(raise).toHaveBeenCalledOnce();
  window.removeEventListener("keydown", keys, true);
});

it("leaves SELECT and NEXT to a page that captured the box, but still says help", async () => {
  const { selection, speech } = await renderScreen("/", { inputMethod: "switch" });
  const move = vi.spyOn(selection, "moveFocus");
  const keys = vi.fn();
  window.addEventListener("keydown", keys, true);
  const release = switchHub.capture();
  act(() => switchHub.emit("emulator", "SELECT"));
  act(() => switchHub.emit("emulator", "NEXT"));
  expect(keys).not.toHaveBeenCalled();
  expect(move).not.toHaveBeenCalled();
  await act(async () => switchHub.emit("emulator", "HELP"));
  expect(speech.spoken.at(-1)).toBe("I need help.");
  release();
  act(() => switchHub.emit("emulator", "NEXT"));
  expect(move).toHaveBeenCalledWith("next");
  window.removeEventListener("keydown", keys, true);
});

it("keeps the physical Arduino available for navigation during an emulated demo", async () => {
  await renderScreen("/", { inputMethod: "switch" });
  const keys = vi.fn();
  window.addEventListener("keydown", keys, true);
  const release = switchHub.capture();
  try {
    act(() => switchHub.emit("arduino", "SELECT"));
    expect(keys).toHaveBeenCalledWith(expect.objectContaining({ key: " " }));
  } finally {
    release();
    window.removeEventListener("keydown", keys, true);
  }
});
