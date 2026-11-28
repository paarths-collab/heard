import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderScreen } from "../app/layout/testScreen";
import { homeButton } from "../app/layout/testNavigation";
import * as audio from "./audio";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("requires explicit audio confirmation and leaves cloud text permission unchanged", async () => {
  vi.spyOn(audio, "recordingMime").mockReturnValue("audio/webm");
  vi.spyOn(audio, "localSpeechStatus").mockResolvedValue("unsupported");
  const { preferences, selection } = await renderScreen("/");
  const before = await preferences.get();
  fireEvent.click(homeButton("Microphone setup"));
  await screen.findByText(/does not expose on-device speech/);
  expect(selection.getTargets().length).toBe(4);
  fireEvent.click(screen.getByRole("button", { name: "Set up cloud audio" }));
  expect(await preferences.get()).toEqual(before);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await preferences.get()).toEqual(before);
  fireEvent.click(screen.getByRole("button", { name: "Set up cloud audio" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Allow audio to Google" }),
  );
  await waitFor(() =>
    expect(
      screen.getByText(/Cloud audio is allowed for this account/),
    ).toBeVisible(),
  );
  const after = await preferences.get();
  expect(after.privacyMode).toBe("smartHybrid");
  expect(after.consent.cloudAudio).toBe(true);
  expect(after.consent.cloudText).toBe(before.consent.cloudText);
});

it("can test the microphone without local transcription or cloud consent and closes it on exit", async () => {
  vi.spyOn(audio, "localSpeechStatus").mockResolvedValue("unsupported");
  const close = vi.fn();
  vi.spyOn(audio, "openMicrophone").mockResolvedValue({
    stream: {} as MediaStream,
    level: () => 0.1,
    close,
  });
  const { preferences, ai } = await renderScreen("/");
  const before = await preferences.get();
  fireEvent.click(homeButton("Microphone setup"));
  fireEvent.click(screen.getByRole("button", { name: "Test microphone" }));
  await act(async () => {});
  expect(screen.getByText(/Microphone opened/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Back to board" }));
  expect(close).toHaveBeenCalledOnce();
  expect(await preferences.get()).toEqual(before);
  expect(ai.calls.transcribe).toBe(0);
});

it("does not reactivate an old cloud-text opt-in when leaving Private mode for audio", async () => {
  vi.spyOn(audio, "recordingMime").mockReturnValue("audio/webm");
  vi.spyOn(audio, "localSpeechStatus").mockResolvedValue("unsupported");
  const { preferences } = await renderScreen("/");
  const prefs = await preferences.get();
  await act(() =>
    preferences.update({
      privacyMode: "private",
      consent: { ...prefs.consent, cloudText: true },
    }),
  );
  fireEvent.click(homeButton("Microphone setup"));
  fireEvent.click(screen.getByRole("button", { name: "Set up cloud audio" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Allow audio to Google" }),
  );
  await waitFor(() =>
    expect(
      screen.getByText(/Cloud audio is allowed for this account/),
    ).toBeVisible(),
  );
  expect((await preferences.get()).consent).toMatchObject({
    cloudAudio: true,
    cloudText: false,
  });
});
