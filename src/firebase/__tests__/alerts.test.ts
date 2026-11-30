import { expect, it, vi } from "vitest";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import { FirestoreHelpAlerts } from "../alerts";

const write = vi.hoisted(() => vi.fn());
vi.mock("../client", () => ({ firebaseError: null, getFirebase: vi.fn() }));
vi.mock("firebase/firestore", () => ({
  doc: vi.fn(), setDoc: write, serverTimestamp: vi.fn(),
  updateDoc: vi.fn(), onSnapshot: vi.fn(),
}));

it.each(["raise", "resolve"] as const)("reports a late rejection of %s after reconnect", async (operation) => {
  vi.useFakeTimers();
  let rejectWrite!: (error: Error) => void;
  write.mockReturnValue(new Promise<void>((_, reject) => { rejectWrite = reject; }));
  const alerts = new FirestoreHelpAlerts({} as Firestore, { currentUser: { uid: "owner" } } as Auth);
  const failure = alerts[operation]().catch(error => error);
  await vi.advanceTimersByTimeAsync(6000);
  rejectWrite(new Error("permission-denied"));
  expect(await failure).toBeInstanceOf(Error);
  vi.useRealTimers();
});
