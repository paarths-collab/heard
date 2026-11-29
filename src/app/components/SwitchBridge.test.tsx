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
