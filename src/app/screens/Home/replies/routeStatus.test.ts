import { expect, it } from "vitest";
import { routeStatus } from "./routeStatus";

const base = { mode: "private", cloudText: false, model: "available", origins: [] } as const;

it("describes the planned route before any result", () => {
  expect(routeStatus(base)).toBe("AI ready · on this device only.");
  expect(routeStatus({ ...base, model: "unavailable" })).toBe(
    "Set up AI to prepare reply suggestions.",
  );
  expect(routeStatus({ ...base, mode: "smartHybrid", cloudText: true })).toBe(
    "Smart Hybrid · this device first, Cloud AI if needed.",
  );
  expect(
    routeStatus({ ...base, mode: "smartHybrid", cloudText: true, model: "unavailable" }),
  ).toBe("Smart Hybrid · Cloud AI until on-device AI is ready.");
  // Smart Hybrid without cloud consent stays on the device.
  expect(routeStatus({ ...base, mode: "smartHybrid" })).toBe(
    "AI ready · on this device only.",
  );
  expect(routeStatus({ ...base, mode: "cloudEnhanced", cloudText: true })).toBe(
    "Cloud Enhanced · replies use Cloud AI.",
  );
});

it("never claims the question stayed on the device when Cloud audio heard it", () => {
  expect(routeStatus({ ...base, mode: "cloudEnhanced", origins: ["device-ai"], questionViaCloud: true })).toBe(
    "Replies made on this device · the question was heard with Cloud audio.",
  );
});

it("reports the route the SDK actually used after a result", () => {
  expect(routeStatus({ ...base, origins: ["history", "device-ai"] })).toBe(
    "Replies made on this device · the question did not leave it.",
  );
  expect(
    routeStatus({
      ...base,
      mode: "smartHybrid",
      cloudText: true,
      model: "unavailable",
      origins: ["cloud-ai"],
    }),
  ).toBe("Replies from Cloud AI · on-device AI isn't ready in this browser.");
  expect(
    routeStatus({ ...base, mode: "smartHybrid", cloudText: true, origins: ["cloud-ai"] }),
  ).toBe("Replies from Cloud AI this time · on-device AI did not answer.");
  expect(
    routeStatus({ ...base, mode: "cloudEnhanced", cloudText: true, origins: ["cloud-ai"] }),
  ).toBe("Replies from Cloud AI · Cloud Enhanced mode.");
});
