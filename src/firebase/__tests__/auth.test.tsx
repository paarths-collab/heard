import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  ServicesProvider,
  useServices,
} from "../../app/services/ServicesProvider";
import { useAuth } from "../hooks";

const sdk = vi.hoisted(() => {
  const user = { uid: "example" };
  const auth = { currentUser: user };
  return {
    auth,
    user,
    popup: vi.fn(async () => ({ user })),
    stop: vi.fn(),
    bootstrap: vi.fn(),
    provider: vi.fn(class {}),
  };
});
vi.mock("../client", () => ({
  firebaseError: null,
  getFirebase: () => ({ auth: sdk.auth, db: {} }),
}));
vi.mock("../profile", () => ({ ensureCommunicatorProfile: sdk.bootstrap }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: sdk.provider,
  signInWithPopup: sdk.popup,
  onAuthStateChanged: (
    _auth: unknown,
    notify: (user: typeof sdk.user) => void,
  ) => {
    notify(sdk.user);
    return sdk.stop;
  },
}));

describe("Google sign-in", () => {
  it("restores the user, bootstraps Communicator sign-in and keeps caregiver sign-in independent", async () => {
    const { result, unmount } = renderHook(
      () => ({ auth: useAuth(), prefs: useServices().preferences }),
      { wrapper: ServicesProvider },
    );
    await waitFor(() => expect(result.current.auth.user).toBe(sdk.user));
    expect(result.current.auth.loading).toBe(false);
    await result.current.auth.signIn();
    expect(sdk.popup).toHaveBeenCalledWith(sdk.auth, expect.any(sdk.provider));
    // The profile bootstrap resolves storage from the newly signed-in user,
    // even when the popup was opened under a guest or a previous account.
    expect(sdk.bootstrap).toHaveBeenCalledWith(sdk.user);
    await result.current.auth.signIn("caregiver");
    expect(sdk.popup).toHaveBeenCalledTimes(2);
    expect(sdk.bootstrap).toHaveBeenCalledTimes(1);
    unmount();
    expect(sdk.stop).toHaveBeenCalledOnce();
  });
});
