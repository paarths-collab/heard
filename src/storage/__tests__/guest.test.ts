import { expect, it } from "vitest";
import { clearGuestSession, createGuestStorage } from "../guest";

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

it("keeps a guest's settings, notes and chosen replies across a reload of the same tab", async () => {
  const tab = storage();
  const first = createGuestStorage(tab);
  await first.preferences.update({
    dwellMs: 800,
    inputMethod: "head",
    privacyMode: "cloudEnhanced",
    consent: { cloudText: true, cloudAudio: false },
    communicationProfile: {
      style: "warm",
      shareWithCloud: true,
      notes: [{ id: "x", cues: "tea", text: "I like tea without sugar.", kind: "preference" }],
    },
  });
  await first.selectedResponses.record("Tea, no sugar.", "Would you like tea?");
  await first.selectedResponses.record("Tea, no sugar.", "More tea?");

  const second = createGuestStorage(tab);
  expect(await second.preferences.get()).toMatchObject({
    dwellMs: 800,
    inputMethod: "head",
    privacyMode: "cloudEnhanced",
    consent: { cloudText: true, cloudAudio: false },
    communicationProfile: { style: "warm", shareWithCloud: true },
  });
  expect(await second.selectedResponses.topRelevant("", 10)).toEqual([
    expect.objectContaining({ text: "Tea, no sugar.", count: 2 }),
  ]);
});

it("never keeps names, and a new tab starts fresh", async () => {
  const tab = storage();
  const first = createGuestStorage(tab);
  await first.preferences.update({ displayName: "Private name", nameAliases: ["Nick"] });
  expect([...tab.items.values()].join("")).not.toMatch(/Private name|Nick/);
  const reloaded = await createGuestStorage(tab).preferences.get();
  expect(reloaded.displayName).toBe("");
  expect((await createGuestStorage(storage()).preferences.get()).privacyMode).toBe("private");
});

it("forgets the saved copy when history is cleared or turned off", async () => {
  const tab = storage();
  const first = createGuestStorage(tab);
  await first.selectedResponses.record("Water, please.", "drink");
  await first.selectedResponses.clear();
  expect(await createGuestStorage(tab).selectedResponses.topRelevant("", 10)).toEqual([]);

  await first.selectedResponses.record("Water, please.", "drink");
  await first.preferences.update({ historyEnabled: false });
  expect(await createGuestStorage(tab).selectedResponses.topRelevant("", 10)).toEqual([]);
});

it("validates everything it reads back and survives blocked storage", async () => {
  const getItem = () =>
    JSON.stringify({
      preferences: {
        dwellMs: -4,
        scanIntervalMs: 999999,
        headSelectHoldMs: "bad",
        privacyMode: "cloudEnhanced", // without cloud-text permission
        inputMethod: "telepathy",
        communicationProfile: { style: "shouting", notes: [{ id: 1 }] },
      },
      selections: [{ text: "ok", count: 2, lastUsedAt: 1 }, { text: 5 }, { text: "x", count: -1, lastUsedAt: 1 }],
    });
  const guest = createGuestStorage({ getItem, setItem: () => {} });
  expect(await guest.preferences.get()).toMatchObject({
    dwellMs: 800,
    scanIntervalMs: 3000,
    headSelectHoldMs: 600,
    privacyMode: "private",
    inputMethod: "pointer",
    consent: { cloudText: false, cloudAudio: false },
    communicationProfile: { style: "default", notes: [] },
  });
  expect((await guest.selectedResponses.topRelevant("", 10)).map((s) => s.text)).toEqual(["ok"]);

  const broken = createGuestStorage({
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  });
  await expect(broken.preferences.update({ dwellMs: 900 })).resolves.toMatchObject({ dwellMs: 900 });
});

it("forgets the guest session when someone signs in", async () => {
  const tab = { ...storage(), removeItem(key: string) { tab.items.delete(key); } };
  const guest = createGuestStorage(tab);
  await guest.selectedResponses.record("Guest reply", "hello");
  clearGuestSession(tab);
  expect(await createGuestStorage(tab).selectedResponses.topRelevant("", 10)).toEqual([]);
});
