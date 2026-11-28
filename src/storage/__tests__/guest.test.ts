import { expect, it } from "vitest";
import { createGuestStorage } from "../guest";

function storage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

it("remembers only guest access timings on reload and never restores consent or private data", async () => {
  const tab = storage();
  const first = createGuestStorage(tab);
  await first.preferences.update({
    dwellMs: 800,
    scanIntervalMs: 1000,
    displayName: "Private name",
    privacyMode: "cloudEnhanced",
    consent: { cloudText: true, cloudAudio: true },
    communicationProfile: { style: "warm", shareWithCloud: true, notes: [{ id: "x", cues: "tea", text: "Private preference", kind: "preference" }] },
  });
  await first.selectedResponses.record("Private reply");
  const second = createGuestStorage(tab);
  expect(await second.preferences.get()).toMatchObject({
    dwellMs: 800,
    scanIntervalMs: 1000,
    displayName: "",
    privacyMode: "private",
    consent: { cloudText: false, cloudAudio: false },
  });
  expect(await second.selectedResponses.topRelevant("", 10)).toEqual([]);
  expect((await second.preferences.get()).communicationProfile).toBeUndefined();
  expect([...tab.items.values()].join("")).not.toMatch(
    /Private|cloudText|consent|displayName/,
  );
  expect((await createGuestStorage(storage()).preferences.get()).dwellMs).toBe(
    1500,
  );
});

it("ignores unknown/malformed fields and bounds saved timing values", async () => {
  const getItem = () =>
    JSON.stringify({
      dwellMs: -4,
      scanIntervalMs: 999999,
      headSelectHoldMs: "bad",
      privacyMode: "cloudEnhanced",
      consent: { cloudText: true },
    });
  const guest = createGuestStorage({ getItem, setItem: () => {} });
  expect(await guest.preferences.get()).toMatchObject({
    dwellMs: 800,
    scanIntervalMs: 3000,
    headSelectHoldMs: 600,
    privacyMode: "private",
    consent: { cloudText: false, cloudAudio: false },
  });
  const broken = createGuestStorage({
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  });
  await expect(
    broken.preferences.update({ dwellMs: 900 }),
  ).resolves.toMatchObject({ dwellMs: 900 });
});
