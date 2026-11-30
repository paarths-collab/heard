import "fake-indexeddb/auto";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { items } from "../../../evaluation/fixture";
import { readRuns } from "../../../evaluation/results";
import { renderScreen } from "../../layout/testScreen";

const sdk = vi.hoisted(() => ({
  generate: vi.fn<(prompt: string, mode: string) => Promise<string[]>>(),
}));
vi.mock("../../../firebase/client", async (original) => ({
  ...(await original<typeof import("../../../firebase/client")>()),
  appCheckReady: Promise.resolve({ app: {} }),
}));
vi.mock("firebase/ai", () => ({
  getAI: () => ({}),
  GoogleAIBackend: class {},
  ThinkingLevel: { MEDIUM: "MEDIUM" },
  InferenceMode: {
    ONLY_ON_DEVICE: "only_on_device",
    ONLY_IN_CLOUD: "only_in_cloud",
  },
  Schema: { object: vi.fn(), array: vi.fn(), string: vi.fn() },
  getGenerativeModel: (_ai: unknown, { mode }: { mode: string }) => ({
    async generateContent(prompt: string) {
      const suggestions = await sdk.generate(prompt, mode);
      return {
        response: {
          inferenceSource: mode === "only_on_device" ? "on_device" : "in_cloud",
          text: () => JSON.stringify({ suggestions }),
        },
      };
    },
  }),
}));

async function choose(label: string) {
  const button = await screen.findByRole("button", { name: label });
  await act(async () => {
    fireEvent.click(button);
  });
}

beforeEach(() => {
  vi.stubGlobal("LanguageModel", {
    availability: async () => "available",
    create: vi.fn(),
  });
});

afterEach(() => {
  sdk.generate.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("runs the same 35 items on each pinned route, reviews a reply, and exports the restored comparison", async () => {
  sdk.generate.mockImplementation(async (prompt) => {
    const abbr = items.find(
      (i) =>
        i.kind === "abbreviation" &&
        prompt.includes("Abbreviation: " + i.abbreviation + "\n"),
    );
    return abbr?.kind === "abbreviation"
      ? [abbr.target]
      : ["A little later, please."];
  });
  const prefs = {
    privacyMode: "smartHybrid" as const,
    consent: { cloudText: true, cloudAudio: false },
    displayName: "Private display name",
  };
  const { preferences, speech, selectedResponses, view } = await renderScreen(
    "/ai",
    prefs,
  );
  await choose("Run on device");
  await screen.findByText(/Run complete · 35\/35/);
  await choose("Run in cloud");
  await screen.findByText(/Run complete · 35\/35/);
  const calls = sdk.generate.mock.calls;
  expect(calls).toHaveLength(70);
  expect(calls.slice(0, 35).map(([prompt]) => prompt)).toEqual(
    calls.slice(35).map(([prompt]) => prompt),
  );
  expect(
    calls.slice(0, 35).every(([, mode]) => mode === "only_on_device"),
  ).toBe(true);
  expect(calls.slice(35).every(([, mode]) => mode === "only_in_cloud")).toBe(
    true,
  );
  expect(calls[11]?.[0]).toContain("We have some time before dinner.");
  expect(calls.some(([prompt]) => prompt.includes(prefs.displayName))).toBe(
    false,
  );
  expect(await preferences.get()).toMatchObject(prefs);
  await waitFor(() =>
    expect(
      within(screen.getByRole("row", { name: /Device AI requests/ })).getByText(
        "35",
      ),
    ).toBeVisible(),
  );
  expect(speech.spoken).toEqual([]);
  expect(await selectedResponses.topRelevant("", 5)).toEqual([]);

  await choose("View results");
  expect(screen.getAllByText("15/15 (100%)")).toHaveLength(2);
  await choose("Device item results");
  await choose("Review unmatched replies");
  await choose("Accept · A little later, please.");
  await choose("None acceptable");
  await choose("Back to results");
  await screen.findByText("Accepted #1");
  await screen.findByText("Rejected");
  view.unmount();

  await renderScreen("/ai", prefs);
  await choose("View results");
  expect(screen.getByText("1/20 (5%)")).toBeVisible();
  expect(screen.getByText("0/20 (0%)")).toBeVisible();
  let blob: Blob | undefined;
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL(input: Blob) {
        blob = input;
        return "blob:fixture-export";
      }
      static revokeObjectURL() {}
    },
  );
  const clicked = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  try {
    await choose("Export JSON");
    expect(clicked.mock.instances[0]).toHaveProperty(
      "download",
      "evaluation-results.json",
    );
    const json = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob!);
    });
    expect(JSON.parse(json)).toMatchObject({
      totalItems: 35,
      runs: [
        {
          route: "ONLY_ON_DEVICE",
          status: "complete",
          summary: { replies: { hits: 1, total: 20 } },
        },
        {
          route: "ONLY_IN_CLOUD",
          status: "complete",
          summary: { abbreviations: { hits: 15, total: 15 } },
        },
      ],
    });
    expect(json).not.toContain(prefs.displayName);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("requires current cloud consent and stops before another request after revocation", async () => {
  const { preferences } = await renderScreen("/ai", {
    privacyMode: "private",
    consent: { cloudText: true, cloudAudio: true },
  });
  await choose("Run in cloud");
  expect(sdk.generate).not.toHaveBeenCalled();
  await act(async () => {
    await preferences.update({ privacyMode: "smartHybrid" });
  });
  sdk.generate.mockImplementationOnce(async () => {
    await preferences.update({
      consent: { cloudText: false, cloudAudio: true },
    });
    return ["Yes, please."];
  });
  await choose("Run in cloud");
  await screen.findByText(/Run interrupted · 1\/35.*Cloud text permission/);
  expect(sdk.generate).toHaveBeenCalledTimes(1);
  expect((await readRuns()).runs.ONLY_IN_CLOUD?.rows).toHaveLength(1);
});

it("lets gaze stop an in-flight item and ignores the late completion", async () => {
  let finish!: (suggestions: string[]) => void;
  sdk.generate.mockImplementationOnce(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const { gazeAt } = await renderScreen("/ai", { inputMethod: "gaze" });
  await screen.findByRole("button", { name: "Run on device" });
  gazeAt("Run on device");
  await waitFor(() => expect(sdk.generate).toHaveBeenCalledTimes(1));
  gazeAt("Stop run");
  await screen.findByText(/Run stopped · 0\/35/);
  await act(async () => {
    finish(["Yes, please."]);
  });
  expect(sdk.generate).toHaveBeenCalledTimes(1);
});
