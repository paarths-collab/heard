import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_PREFERENCES } from "../../../contracts";
import { renderScreen } from "../../layout/testScreen";
import { useServices } from "../../services/ServicesProvider";

const auth = vi.hoisted(() => ({ signedIn: false, login: vi.fn() }));
vi.mock("../../../firebase", async (original) => ({
  ...(await original<typeof import("../../../firebase")>()),
  useProfile: () => ({ profile: null }),
  useAuth() {
    const { preferences } = useServices();
    return {
      user: auth.signedIn
        ? { uid: "owner", displayName: "Communicator" }
        : null,
      loading: false,
      signIn: async (role: string) => {
        auth.login(role);
        auth.signedIn = true;
        await preferences.update({ profileId: "owner" });
      },
    };
  },
}));

beforeEach(() => {
  auth.signedIn = false;
  auth.login.mockClear();
});

it("returns to the guest board from setup through a registered gaze target", async () => {
  const { gazeAt, preferences } = await renderScreen("/setup?step=Privacy", {
    inputMethod: "gaze",
  });
  expect(screen.getByRole("heading", { name: "Google account" })).toBeVisible();
  gazeAt("Continue as guest");
  expect(screen.getByRole("region", { name: "Essentials" })).toBeVisible();
  expect((await preferences.get()).profileId).toBeNull();
  expect(auth.login).not.toHaveBeenCalled();
});

it("requires sign-in for a fresh device, skips each optional step, and speaks a selected essential", async () => {
  const { preferences, ai, speech, phrases } = await renderScreen(
    "/setup?step=Privacy",
  );
  const prepare = vi.spyOn(ai, "initializeLocalModel");
  const verify = vi.spyOn(speech, "verifyOfflineVoice");
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    );
  });
  expect(auth.login).toHaveBeenCalledWith("communicator");
  for (const heading of [
    "Names",
    "Language",
    "Camera test",
    "Microphone test",
    "Audio output",
    "Input method",
    "On-device AI",
    "Privacy",
    "Get to know me",
  ]) {
    expect(screen.getByRole("heading", { name: heading })).toBeVisible();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    });
  }
  expect(await preferences.get()).toEqual({
    ...DEFAULT_PREFERENCES,
    profileId: "owner",
  });
  expect(prepare).not.toHaveBeenCalled();
  expect(verify).not.toHaveBeenCalled();
  expect(speech.spoken).toEqual([]);
  const phrase = phrases.list()[0]!;
  const essentials = within(screen.getByRole("region", { name: "Essentials" }));
  await act(async () => {
    fireEvent.click(essentials.getByRole("button", { name: phrase.text }));
  });
  expect(speech.spoken).toEqual([phrase.text]);
  expect(ai.calls).toEqual({ replies: 0, abbreviation: 0, transcribe: 0 });
});

it("finishes setup from the optional Get to know me step", async () => {
  auth.signedIn = true;
  const { preferences } = await renderScreen("/setup?step=Get+to+know+me");
  await preferences.update({ profileId: "owner" });
  await act(async () => {});
  expect(screen.getByRole("heading", { name: "Get to know me" })).toBeVisible();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start Get to know me" }));
  });
  for (const name of ["Warm", "Skip this", "Skip this", "Skip this", "Skip this", "Finish"])
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name }));
    });
  expect((await preferences.get()).communicationProfile?.style).toBe("warm");
  expect(screen.getByRole("region", { name: "Essentials" })).toBeVisible();
});
