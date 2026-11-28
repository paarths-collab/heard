import "fake-indexeddb/auto";
import { act, renderHook, screen } from "@testing-library/react";
import type { User } from "firebase/auth";
import { expect, it, vi } from "vitest";
import { useServices } from "../../app/services/ServicesProvider";
import { keyboardSession } from "../../communication/keyboard/session";
import { DEFAULT_PREFERENCES } from "../../contracts";
import { createLocalStorage } from "../../storage";
import { DATABASE_NAME } from "../../storage/database";
import { AccountSession } from "../AccountSession";
import { storageForUser } from "../accountStorage";

const sdk = vi.hoisted(() => ({
  user: null as User | null,
  observer: undefined as ((user: User | null) => void) | undefined,
}));
vi.mock("firebase/auth", async (original) => ({
  ...(await original<typeof import("firebase/auth")>()),
  onAuthStateChanged: (
    _auth: unknown,
    observer: (user: User | null) => void,
  ) => {
    sdk.observer = observer;
    return () => {
      sdk.observer = undefined;
    };
  },
}));
vi.mock("../client", () => ({
  firebaseError: null,
  appCheckReady: Promise.resolve({ app: {} }),
  getFirebase: () => ({
    app: { options: { projectId: "demo-isolation" } },
    auth: {
      get currentUser() {
        return sdk.user;
      },
    },
    db: {},
  }),
}));

async function changeAccount(uid: string | null) {
  await act(async () => {
    sdk.user = uid === null ? null : ({ uid } as User);
    sdk.observer!(sdk.user);
  });
}

it("isolates restored accounts, signed-out visits and legacy data across the whole service tree", async () => {
  const legacy = createLocalStorage(DATABASE_NAME);
  const allow = { cloudText: true, cloudAudio: true };
  await legacy.preferences.update({
    profileId: "first",
    privacyMode: "cloudEnhanced",
    consent: allow,
  });
  await legacy.selectedResponses.record("Unattributed history");

  const { result } = renderHook(useServices, { wrapper: AccountSession });
  expect(screen.getByText("Opening your communication board…")).toBeVisible();
  await changeAccount("first");
  const first = result.current;
  expect(await first.preferences.get()).toEqual(DEFAULT_PREFERENCES);
  expect(await first.selectedResponses.topRelevant("", 10)).toEqual([]);
  await first.preferences.update({
    displayName: "First",
    privacyMode: "cloudEnhanced",
    consent: allow,
  });
  await first.selectedResponses.record("First account reply");
  await storageForUser(sdk.user!).ngramModel.save("First account model");
  first.conversation.addUtterance("First question?", true);
  keyboardSession(first).compose("First draft");
  const stop = vi.spyOn(first.speech, "stop");

  await changeAccount("second");
  const second = result.current;
  expect(stop).toHaveBeenCalledOnce();
  expect(first.conversation.getState().lastQuestion).toBeNull();
  expect(second.conversation.getState().lastQuestion).toBeNull();
  expect(keyboardSession(second).snapshot().text).toBe("");
  expect(await second.preferences.get()).toEqual(DEFAULT_PREFERENCES);
  expect(await storageForUser(sdk.user!).ngramModel.load()).toBeNull();
  // Even a completion holding an old service handle cannot write to the new owner.
  await first.selectedResponses.record("Late first account reply");
  expect(await second.selectedResponses.topRelevant("", 10)).toEqual([]);
  await second.selectedResponses.record("Second account reply");
  await second.preferences.update({
    privacyMode: "smartHybrid",
    consent: { cloudText: true, cloudAudio: false },
  });

  await changeAccount(null);
  expect(await result.current.preferences.get()).toEqual(DEFAULT_PREFERENCES);
  expect(await result.current.selectedResponses.topRelevant("", 10)).toEqual(
    [],
  );
  await result.current.selectedResponses.record("Guest reply");
  await changeAccount("first");
  expect(await result.current.preferences.get()).toMatchObject({
    displayName: "First",
    consent: allow,
  });
  expect(
    await result.current.selectedResponses.topRelevant("", 10),
  ).toHaveLength(2);
  expect(keyboardSession(result.current).snapshot().text).toBe("");
  await result.current.selectedResponses.clear();
  expect(await storageForUser(sdk.user!).ngramModel.load()).toBeNull();
  await changeAccount("second");
  expect(
    await result.current.selectedResponses.topRelevant("", 10),
  ).toMatchObject([{ text: "Second account reply" }]);
  expect((await result.current.preferences.get()).consent).toEqual({
    cloudText: true,
    cloudAudio: false,
  });
  await changeAccount(null);
  expect(await result.current.selectedResponses.topRelevant("", 10)).toEqual(
    [],
  );
});
