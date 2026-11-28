import { flushSync } from "react-dom";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderScreen } from "../../layout/testScreen";

async function choose(label: string) {
  await act(async () => {
    for (
      let page = 0;
      page < 8 && !screen.queryByRole("button", { name: label });
      page++
    ) {
      const more = screen.queryByRole("button", { name: "More options" });
      if (!more) break;
      flushSync(() => fireEvent.click(more));
    }
    fireEvent.click(screen.getByRole("button", { name: label }));
  });
}

afterEach(() => vi.restoreAllMocks());

it("keeps text and audio off in Private and requires an independent selection for each consent", async () => {
  const { preferences } = await renderScreen("/settings?section=Privacy");
  for (const label of ["Cloud text off", "Cloud audio off"]) {
    expect(screen.getByRole("button", { name: label })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await choose(label);
  }
  const off = { cloudText: false, cloudAudio: false };
  expect(await preferences.get()).toMatchObject({
    privacyMode: "private",
    consent: off,
  });
  await choose("Change privacy mode");
  await choose("Smart Hybrid");
  expect(await preferences.get()).toMatchObject({
    privacyMode: "smartHybrid",
    consent: off,
  });
  await choose("Cloud audio off");
  expect((await preferences.get()).consent).toEqual(off);
  await choose("Allow cloud audio");
  expect((await preferences.get()).consent).toEqual({
    cloudText: false,
    cloudAudio: true,
  });
  await choose("Cloud text off");
  await choose("Allow cloud text");
  await choose("Cloud audio on");
  expect((await preferences.get()).consent).toEqual({
    cloudText: true,
    cloudAudio: false,
  });
  await choose("Change privacy mode");
  await choose("Private");
  expect(await preferences.get()).toMatchObject({
    privacyMode: "private",
    consent: off,
  });
});

it("keeps history on cancel, then clears the current account's history after confirmation", async () => {
  const { preferences, selectedResponses } = await renderScreen(
    "/settings?section=History",
  );
  await selectedResponses.record("Yes, please.");
  const remove = vi.spyOn(selectedResponses, "clear");
  await choose("History on");
  expect((await preferences.get()).historyEnabled).toBe(false);
  await choose("Delete history");
  await choose("Cancel");
  expect(remove).not.toHaveBeenCalled();
  expect(await selectedResponses.topRelevant("", 5)).toHaveLength(1);
  await choose("Delete history");
  await choose("Confirm delete history");
  expect(remove).toHaveBeenCalledOnce();
  expect(await selectedResponses.topRelevant("", 5)).toEqual([]);
  expect(screen.getByText("History deleted.")).toBeVisible();
});

it("pages gaze controls and keeps a return target on every privacy panel", async () => {
  const { gazeAt, preferences } = await renderScreen("/settings", {
    inputMethod: "gaze",
  });
  gazeAt("More options");
  gazeAt("Privacy and AI");
  gazeAt("Privacy");
  gazeAt("Change privacy mode");
  gazeAt("Cloud Enhanced");
  await act(async () => {});
  gazeAt("Cloud audio off");
  gazeAt("Allow cloud audio");
  await act(async () => {});
  expect(await preferences.get()).toMatchObject({
    privacyMode: "cloudEnhanced",
    consent: { cloudText: false, cloudAudio: true },
  });
  gazeAt("Back");
  gazeAt("Back");
  gazeAt("Home");
  expect(screen.getByRole("heading", { name: "Home" })).toBeVisible();
});

it("opens the AI Dashboard through the gaze settings menu", async () => {
  const { gazeAt } = await renderScreen("/settings", { inputMethod: "gaze" });
  gazeAt("More options");
  gazeAt("Privacy and AI");
  gazeAt("More options");
  gazeAt("More options");
  gazeAt("AI Dashboard");
  expect(screen.getByRole("heading", { name: "AI Dashboard" })).toBeVisible();
});

it("keeps the helper's touch controls working after selecting switch scanning", async () => {
  const { preferences } = await renderScreen("/settings?section=Input+method");
  await choose("Switch scanning");
  await choose("Back");
  await choose("Scan interval");
  fireEvent.keyDown(window, { key: "Enter" });
  await act(async () => {});
  expect(await preferences.get()).toMatchObject({
    inputMethod: "switch",
    scanIntervalMs: 1400,
  });
});

it("releases a camera stream even if permission arrives after leaving the test", async () => {
  let allow!: (stream: MediaStream) => void;
  const getUserMedia = vi.fn(
    () =>
      new Promise<MediaStream>((resolve) => {
        allow = resolve;
      }),
  );
  const original = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  try {
    await renderScreen("/settings?section=Camera");
    await choose("Start camera");
    expect(getUserMedia).toHaveBeenCalledWith({ video: true });
    await choose("Back");
    const stop = vi.fn();
    await act(async () => {
      allow({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    });
    expect(stop).toHaveBeenCalledOnce();
  } finally {
    if (original) Object.defineProperty(navigator, "mediaDevices", original);
    else Reflect.deleteProperty(navigator, "mediaDevices");
  }
});

it("opens the registered gaze calibration and restores switch input when a helper cancels", async () => {
  const { preferences } = await renderScreen("/settings?section=Input+method", {
    inputMethod: "switch",
  });
  await choose("Webcam gaze (experimental)");
  expect(
    await screen.findByRole("heading", { name: "Webcam gaze calibration" }),
  ).toBeVisible();
  expect((await preferences.get()).inputMethod).toBe("gaze");
  await choose("Cancel");
  expect(
    await screen.findByRole("heading", { name: "Input method" }),
  ).toBeVisible();
  expect((await preferences.get()).inputMethod).toBe("switch");
});

it("tests the selected local voice only after disconnection", async () => {
  const { speech, preferences } = await renderScreen(
    "/settings?section=Audio+output",
  );
  const verify = vi.spyOn(speech, "verifyOfflineVoice");
  await choose("Choose voice");
  await choose("Fake voice · en-US · local");
  expect((await preferences.get()).voiceId).toBe("fake-voice");
  await choose("Speak sample");
  expect(speech.spoken).toEqual(["This is my communication voice."]);
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  await choose("Check offline voice");
  expect(verify).not.toHaveBeenCalled();
  online.mockReturnValue(false);
  await choose("Check offline voice");
  expect(verify).toHaveBeenCalledWith("fake-voice");
});

it("shows model download progress and leaves privacy unchanged on unavailability", async () => {
  const { ai, preferences } = await renderScreen(
    "/settings?section=On-device+AI",
  );
  let finish!: () => void;
  const initialize = vi
    .spyOn(ai, "initializeLocalModel")
    .mockImplementation((progress) => {
      progress?.(0.4);
      return new Promise((resolve) => {
        finish = () => resolve("unavailable");
      });
    });
  expect(initialize).not.toHaveBeenCalled();
  await choose("Prepare on-device AI");
  expect(screen.getByRole("progressbar")).toHaveAttribute("value", "0.4");
  await act(async () => finish());
  expect(screen.getByText(/saved communication still works/i)).toBeVisible();
  expect(await preferences.get()).toMatchObject({
    privacyMode: "private",
    consent: { cloudText: false, cloudAudio: false },
  });
});

it("measures microphone input locally and closes the audio context and tracks on exit", async () => {
  const stop = vi.fn();
  const close = vi.fn(async () => {});
  const track = Object.assign(new EventTarget(), { stop });
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [track] }));
  const original = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      createAnalyser() {
        return {
          fftSize: 512,
          getByteTimeDomainData: (samples: Uint8Array) => samples.fill(160),
        };
      }
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      async resume() {}
      close = close;
    },
  );
  try {
    await renderScreen("/settings?section=Microphone");
    await choose("Start microphone");
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(screen.getByRole("meter")).toHaveProperty("value", 0.25);
    await choose("Back");
    expect(stop).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
    if (original) Object.defineProperty(navigator, "mediaDevices", original);
    else Reflect.deleteProperty(navigator, "mediaDevices");
  }
});

it("lets the user speak a picture-only phrase and keeps its accessible name", async () => {
  const { speech } = await renderScreen("/settings?section=Phrase+pictures");
  await choose("Show pictures only");
  await choose("Choose a phrase");
  await choose("Thank you.");
  await choose("Choose a symbol");
  await choose("🎵 Music");
  await choose("Back");
  await choose("Back");
  await choose("Back");
  await choose("Back");
  await choose("Home");
  await choose("More");
  const card = screen.getByRole("button", { name: "Thank you." });
  expect(card).toHaveTextContent("🎵");
  expect(card).not.toHaveTextContent("Thank you.");
  expect(speech.spoken).toEqual([]);
  await choose("Thank you.");
  expect(speech.spoken).toEqual(["Thank you."]);
});
