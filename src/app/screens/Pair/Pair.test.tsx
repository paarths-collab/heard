import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../services/ServicesProvider";
import { SelectionController } from "../../../accessibility/controller/SelectionController";
import { InMemoryPreferencesRepo } from "../../../contracts/fakes";
import { inviteLifetimeMs } from "../../../firebase/pairing/invites";
import Pair from "./index";

const stub = vi.hoisted(() => ({
  uid: null as string | null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  claim: vi.fn(),
  receipt: vi.fn(),
}));
vi.mock("../../../firebase", () => ({
  useAuth: () => ({
    user: stub.uid ? { uid: stub.uid, email: stub.uid + "@example.test" } : null,
    signIn: stub.signIn,
    signOut: stub.signOut,
  }),
  getFirebase: () => ({ db: {} }),
}));
vi.mock("../../../firebase/pairing/invites", async (original) => ({
  ...(await original<typeof import("../../../firebase/pairing/invites")>()),
  claimInvite: stub.claim,
}));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  doc: vi.fn(),
  getDocFromServer: stub.receipt,
}));

const token = "A".repeat(43);
async function openLink(fragment = "#owner." + token) {
  history.replaceState({ example: true }, "", "/pair" + fragment);
  const selection = new SelectionController();
  selection.setCooldownMs(0);
  const services = {
    selection,
    preferences: new InMemoryPreferencesRepo({ inputMethod: "pointer" }),
  };
  const app = () => (
    <StrictMode>
      <BrowserRouter>
        <ServicesProvider services={services}>
          <Pair />
        </ServicesProvider>
      </BrowserRouter>
    </StrictMode>
  );
  const view = render(app());
  await act(async () => {});
  return () => view.rerender(app());
}

beforeEach(() => {
  vi.resetAllMocks();
  stub.uid = null;
});
afterEach(() => {
  history.replaceState(null, "", "/");
  vi.useRealTimers();
});

it("removes the fragment, retains the link through sign-in and confirms the claim", async () => {
  const refresh = await openLink();
  expect(location.hash).toBe("");
  expect(history.state.example).toBe(true);
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ),
  );
  expect(stub.signIn).toHaveBeenCalledWith("caregiver");
  stub.uid = "caregiver";
  refresh();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" })),
  );
  expect(stub.claim).toHaveBeenCalledOnce();
  expect(stub.claim).toHaveBeenCalledWith(
    {},
    { profileId: "owner", token },
    "caregiver",
  );
  expect(screen.getByText("You’re paired with this profile.")).toBeVisible();
});

it("identifies the owner and permits switching accounts before claiming", async () => {
  stub.uid = "owner";
  await openLink();
  expect(screen.getByText(/signed in as the profile owner/)).toBeVisible();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Sign out" })),
  );
  expect(stub.signOut).toHaveBeenCalledOnce();
  expect(stub.claim).not.toHaveBeenCalled();
});

it("lets a caregiver switch from the wrong account before accepting", async () => {
  stub.uid = "wrong-account";
  const refresh = await openLink();
  expect(screen.getByText("Signed in as wrong-account@example.test.")).toBeVisible();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Use another Google account" })),
  );
  expect(stub.signOut).toHaveBeenCalledOnce();
  expect(stub.claim).not.toHaveBeenCalled();
  stub.uid = null;
  refresh();
  expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  stub.uid = "caregiver";
  refresh();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" })),
  );
  expect(stub.claim).toHaveBeenCalledExactlyOnceWith(
    {},
    { profileId: "owner", token },
    "caregiver",
  );
});

it("scrubs malformed invitations and explains how to recover", async () => {
  await openLink("#malformed");
  expect(location.hash).toBe("");
  expect(screen.getByText(/Invalid invitation/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Back to Home" }));
  expect(location.pathname).toBe("/");
});

it("reports expiry after the maximum possible lifetime on the open page", async () => {
  vi.useFakeTimers();
  stub.uid = "caregiver";
  await openLink();
  act(() => vi.advanceTimersByTime(inviteLifetimeMs));
  expect(screen.getByText(/invitation has expired/)).toBeVisible();
  expect(screen.queryByText("Accept invitation")).toBeNull();
});

it.each([
  [token, /already used this invitation/],
  [undefined, /may have expired, been used/],
] as const)(
  "handles a denied claim using only the caller’s membership (%s)",
  async (receiptToken, message) => {
    stub.uid = "caregiver";
    stub.claim.mockRejectedValue({ code: "permission-denied" });
    stub.receipt.mockResolvedValue({
      data: () =>
        receiptToken
          ? { inviteToken: receiptToken, status: "active" }
          : undefined,
    });
    await openLink();
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Accept invitation" }),
      ),
    );
    expect(screen.getByText(message)).toBeVisible();
  },
);
