import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../app/services/ServicesProvider";
import { SelectionController } from "../../accessibility/controller/SelectionController";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { AddCaregiver, CaregiverList } from "./index";

const stub = vi.hoisted(() => ({
  create: vi.fn(),
  cancel: vi.fn(),
  qr: vi.fn(),
  revoke: vi.fn(),
  subscribe: vi.fn(),
}));
vi.mock("../hooks", () => ({ useAuth: () => ({ user: { uid: "owner" } }) }));
vi.mock("../client", async (original) => ({
  ...(await original<typeof import("../client")>()),
  getFirebase: () => ({ db: {} }),
}));
vi.mock("./invites", async (original) => ({
  ...(await original<typeof import("./invites")>()),
  createInvite: stub.create,
  cancelInvite: stub.cancel,
  revokeCaregiver: stub.revoke,
}));
vi.mock("qrcode", () => ({ default: { toDataURL: stub.qr } }));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  doc: vi.fn(),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  onSnapshot: stub.subscribe,
}));

async function mount(component: React.ReactElement) {
  const selection = new SelectionController();
  selection.setCooldownMs(0);
  render(
    <ServicesProvider
      services={{
        selection,
        preferences: new InMemoryPreferencesRepo({ inputMethod: "pointer" }),
      }}
    >
      {component}
    </ServicesProvider>,
  );
  await act(async () => {});
}

afterEach(() => vi.useRealTimers());

it("shows the same fragment link in the QR and anchor, counts down and cancels the invite", async () => {
  vi.useFakeTimers();
  const invite = {
    profileId: "owner",
    token: "A".repeat(43),
    expiresAt: Date.now() + 600_000,
  };
  stub.create.mockResolvedValue(invite);
  stub.qr.mockResolvedValue("data:image/png;base64,AA==");
  const stop = vi.fn();
  stub.subscribe.mockReturnValue(stop);
  await mount(<AddCaregiver />);
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Create invitation" })),
  );
  expect(stub.create).toHaveBeenCalledWith({}, "owner");
  const url = location.origin + "/pair#owner." + invite.token;
  expect(screen.getByRole("link")).toHaveAttribute("href", url);
  // Settings projects the anchor into a tile, so the URL itself must be readable.
  expect(screen.getByText(url)).toBeVisible();
  expect(stub.qr).toHaveBeenCalledWith(url, expect.anything());
  expect(
    screen.getByRole("img", { name: "Caregiver pairing link" }),
  ).toBeVisible();
  expect(screen.getByRole("timer")).toHaveTextContent("10:00");
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByRole("timer")).toHaveTextContent("9:59");
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" })),
  );
  expect(stub.cancel).toHaveBeenCalledWith({}, invite);
  expect(screen.queryByRole("link")).toBeNull();
  expect(stop).toHaveBeenCalledOnce();
});

it("lets the owner select a caregiver and revokes only the displayed member", async () => {
  stub.subscribe.mockImplementation((_query, next) => {
    next({ docs: [{ id: "alice" }, { id: "bob" }] });
    return vi.fn();
  });
  await mount(<CaregiverList />);
  fireEvent.click(screen.getByRole("button", { name: "Next caregiver" }));
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Revoke access for bob" }),
    ),
  );
  expect(stub.revoke).toHaveBeenCalledWith({}, "owner", "bob");
  expect(screen.getByText("Caregiver access revoked.")).toBeVisible();
});
