import { act, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { expect, it, vi } from "vitest";
import { DEFAULT_PREFERENCES } from "../../../contracts";
import { FakeAIService, FakeSpeechService } from "../../../contracts/fakes";
import {
  createDefaultServices,
  ServicesContext,
} from "../../services/ServicesProvider";
import { Readiness } from "./Usage";

const cache = vi.hoisted(() => ({
  watch: vi.fn(
    (
      _q: unknown,
      _options: unknown,
      next: (value: { empty: boolean }) => void,
    ) => {
      next({ empty: false });
      return () => {};
    },
  ),
}));
vi.mock("../../../firebase/hooks", () => ({
  useAuth: () => ({ user: { uid: "fixture" } }),
}));
vi.mock("../../../firebase/client", () => ({
  getFirebase: () => ({ db: {} }),
  appCheckReady: Promise.resolve({}),
  firebaseError: null,
}));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  collection: () => ({}),
  query: () => ({}),
  onSnapshot: cache.watch,
}));

it("reports the selected verified voice, current worker and local phrase cache", async () => {
  const ai = new FakeAIService();
  const speech = new FakeSpeechService();
  vi.spyOn(speech, "voices").mockResolvedValue([
    {
      id: "voice",
      name: "Test voice",
      lang: "en",
      localService: true,
      offlineVerified: true,
    },
    {
      id: "other",
      name: "Other voice",
      lang: "en",
      localService: true,
      offlineVerified: false,
    },
  ]);
  const services = createDefaultServices({ ai, speech });
  const workers = Object.assign(new EventTarget(), {
    controller: null as object | null,
  });
  const original = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: workers,
  });
  try {
    const wrapper = ({ children }: PropsWithChildren) => (
      <ServicesContext.Provider value={services}>
        {children}
      </ServicesContext.Provider>
    );
    const view = render(
      <Readiness prefs={{ ...DEFAULT_PREFERENCES, voiceId: "voice" }} />,
      { wrapper },
    );
    expect(await screen.findByText("Test voice · verified")).toBeVisible();
    expect(screen.getByText("Cached")).toBeVisible();
    expect(cache.watch.mock.calls[0]?.[1]).toEqual({ source: "cache" });
    expect(screen.getByText("No worker controlling this page")).toBeVisible();
    act(() => {
      workers.controller = {};
      workers.dispatchEvent(new Event("controllerchange"));
      ai.setStatus("downloadable");
    });
    expect(screen.getByText("Ready")).toBeVisible();
    expect(screen.getByText("downloadable")).toBeVisible();
    view.rerender(
      <Readiness prefs={{ ...DEFAULT_PREFERENCES, voiceId: "other" }} />,
    );
    expect(
      await screen.findByText("No offline verification for selected voice"),
    ).toBeVisible();
    expect(speech.spoken).toEqual([]);
  } finally {
    if (original) Object.defineProperty(navigator, "serviceWorker", original);
    else Reflect.deleteProperty(navigator, "serviceWorker");
  }
});
