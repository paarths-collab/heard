import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { HelpAlertService } from "../../../contracts";
import { PointerDwellAdapter } from "../../../accessibility/pointer/PointerDwellAdapter";
import {
  InMemoryHelpAlerts,
  InMemoryPhraseRepo,
  InMemoryPreferencesRepo,
} from "../../../contracts/fakes";
import {
  createDefaultServices,
  ServicesContext,
} from "../../services/ServicesProvider";
import { createPhraseRepo } from "../../../firebase";
import {
  profileName,
  watchMemberships,
  watchSync,
  type Memberships,
} from "./subscriptions";
import Caregiver from "./index";

const auth = vi.hoisted(() => ({ uid: "caregiver", signIn: vi.fn() }));
vi.mock("../../../firebase", async (original) => ({
  ...(await original<typeof import("../../../firebase")>()),
  useAuth: () => ({
    user: auth.uid
      ? { uid: auth.uid, providerData: [{ providerId: "google.com" }] }
      : null,
    signIn: auth.signIn,
  }),
  createPhraseRepo: vi.fn(),
}));
vi.mock("./subscriptions", async (original) => ({
  ...(await original<typeof import("./subscriptions")>()),
  profileName: vi.fn(),
  watchMemberships: vi.fn(),
  watchSync: vi.fn(),
}));

let repo: InMemoryPhraseRepo;
const stopMemberships = vi.fn();
const stopSync = vi.fn();
const snapshot = (fromCache: boolean, hasPendingWrites: boolean) => ({
  fromCache,
  hasPendingWrites,
  isEqual: () => false,
});
beforeEach(() => {
  vi.resetAllMocks();
  auth.uid = "caregiver";
  repo = new InMemoryPhraseRepo();
  vi.mocked(createPhraseRepo).mockReturnValue(repo);
  vi.mocked(profileName).mockImplementation(async (id) => "Profile " + id);
  vi.mocked(watchMemberships).mockImplementation((_uid, next) => {
    next({ active: ["owner"], revoked: [] });
    return stopMemberships;
  });
  vi.mocked(watchSync).mockImplementation((_id, next) => {
    next(snapshot(false, false));
    return stopSync;
  });
});

async function open(alerts = new InMemoryHelpAlerts()) {
  const value = createDefaultServices({
    preferences: new InMemoryPreferencesRepo(),
    alerts,
  });
  const view = (
    <ServicesContext.Provider value={value}>
      <Caregiver />
    </ServicesContext.Provider>
  );
  const mounted = render(view);
  await act(async () => {});
  return { ...mounted, selection: value.selection };
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function field(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
const code = "Shortcut code (optional)";
const lastWatch = () => vi.mocked(watchSync).mock.calls.at(-1)!;
function memberships(value: Memberships) {
  act(() => vi.mocked(watchMemberships).mock.calls.at(-1)![1](value));
}

it("requires caregiver sign-in before querying any profiles", async () => {
  auth.uid = "";
  const { selection } = await open();
  expect(watchMemberships).not.toHaveBeenCalled();
  expect(selection.getTargets().map((t) => t.label)).toContain(
    "Sign in with Google",
  );
  await act(async () => click("Sign in with Google"));
  expect(auth.signIn).toHaveBeenCalledWith("caregiver");
});

it("explains pairing for a new caregiver and scopes the editor to the chosen profile", async () => {
  vi.mocked(watchMemberships).mockImplementation((_uid, next) => {
    next({ active: [], revoked: [] });
    return stopMemberships;
  });
  await open();
  expect(screen.getByText(/Scan the QR code/)).toBeVisible();
  expect(createPhraseRepo).not.toHaveBeenCalled();
  memberships({ active: ["first", "second"], revoked: ["third"] });
  await screen.findByRole("option", { name: "Profile second" });
  expect(screen.queryByRole("option", { name: /third/ })).toBeNull();
  field("Communicator profile", "second");
  expect(createPhraseRepo).toHaveBeenCalledWith("second");
  click("Add phrase");
  field("Phrase text", "Draft for second");
  field("Communicator profile", "first");
  expect(createPhraseRepo).toHaveBeenCalledWith("first");
  expect(stopSync).toHaveBeenCalled();
  expect(screen.queryByDisplayValue("Draft for second")).toBeNull();
});

it("creates q5, warns about the fifth pin, and edits or clears its code", async () => {
  await open();
  click("Add phrase");
  field("Phrase text", "Please open the window.");
  field(code, "q5");
  field("Category", "daily");
  fireEvent.click(screen.getByLabelText("Pinned"));
  expect(screen.getByText(/first four pinned/)).toBeVisible();
  await act(async () => click("Save phrase"));
  const group = within(screen.getByRole("region", { name: "Daily needs" }));
  expect(group.getByText("q5")).toBeVisible();
  expect(group.getByText("Pinned")).toBeVisible();
  expect(screen.getByText(/first four pinned/)).toBeVisible();
  click("Edit Please open the window.");
  field(code, "");
  field("Phrase text", "Open the window, please.");
  fireEvent.click(screen.getByLabelText("Pinned"));
  await act(async () => click("Save phrase"));
  expect(repo.list().at(-1)).toMatchObject({
    id: expect.stringMatching(/^p_/),
    text: "Open the window, please.",
    pinned: false,
  });
  expect(screen.queryByText(/first four pinned/)).toBeNull();
});

it("lets native Pinned clicks and Space change the form without confirming a dwell selection", async () => {
  const { selection } = await open();
  click("Add phrase");
  field("Phrase text", "Please open the window.");
  field(code, "q5");
  const pointer = new PointerDwellAdapter();
  await pointer.start(selection);
  try {
    const pinned = screen.getByRole("checkbox", { name: "Pinned" });
    pinned.focus();
    const idle = selection.getState();
    fireEvent.click(pinned);
    expect(pinned).toBeChecked();
    expect(selection.getState()).toBe(idle);

    const user = userEvent.setup();
    await user.keyboard("[Space]");
    expect(pinned).not.toBeChecked();
    expect(selection.getState()).toBe(idle);
    await user.keyboard("[Space]");
    expect(pinned).toBeChecked();

    await act(async () => click("Save phrase"));
    expect(repo.list().find((phrase) => phrase.code === "q5")?.pinned).toBe(true);
  } finally {
    act(() => pointer.stop());
  }
});

it("rejects malformed codes, visible duplicates and concurrently claimed codes", async () => {
  await open();
  const create = vi.spyOn(repo, "create");
  click("Add phrase");
  field("Phrase text", "Hello");
  field(code, "q100");
  click("Save phrase");
  expect(screen.getByRole("alert")).toHaveTextContent("one or two digits");
  field(code, "q1");
  click("Save phrase");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Shortcut q1 is already in use",
  );
  expect(create).not.toHaveBeenCalled();
  field(code, "q5");
  create.mockRejectedValueOnce(new Error("Phrase code already used: q5"));
  await act(async () => click("Save phrase"));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Shortcut q5 is already in use",
  );
  expect(screen.getByLabelText("Phrase text")).toHaveValue("Hello");
});

it("swaps neighbors within the category and requires confirmation before deletion", async () => {
  await repo.create({
    text: "Elsewhere",
    displayOrder: 1,
    category: "daily",
    pinned: false,
  });
  await repo.reorder(["q1", "p_1", "q2", "q3", "q4"]);
  await open();
  await act(async () => click("Move Please adjust my pillow. up"));
  expect(repo.list().map((p) => p.id)).toEqual(["q2", "p_1", "q1", "q3", "q4"]);
  await act(async () => click("Move Please adjust my pillow. down"));
  expect(repo.list()[0]?.id).toBe("q1");
  click("Delete Elsewhere");
  click("Cancel");
  expect(screen.getByText("Elsewhere")).toBeVisible();
  click("Delete Elsewhere");
  await act(async () => click("Confirm delete"));
  expect(screen.queryByText("Elsewhere")).toBeNull();
});

it("waits for a server snapshot without pending writes before displaying Saved", async () => {
  vi.mocked(watchSync).mockImplementation((_id, next) => {
    next(snapshot(true, false));
    return stopSync;
  });
  await open();
  expect(screen.getByText("Waiting for connection")).toBeVisible();
  act(() => lastWatch()[1](snapshot(false, true)));
  expect(screen.queryByText("Saved")).toBeNull();
  act(() => lastWatch()[1](snapshot(false, false)));
  expect(screen.getByText("Saved")).toBeVisible();
});

it.each(["revoked", "deleted"])(
  "closes an open editor when membership is revoked or deleted (%s)",
  async (status) => {
    await open();
    click("Edit Please adjust my pillow.");
    memberships({
      active: ["another"],
      revoked: status === "revoked" ? ["owner"] : [],
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "access to this profile was removed",
    );
    expect(screen.queryByLabelText("Phrase text")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add phrase" })).toBeNull();
    expect(createPhraseRepo).not.toHaveBeenCalledWith("another");
    expect(stopSync).toHaveBeenCalled();
  },
);

it("blocks edits immediately if Firestore rejects a write before membership updates", async () => {
  vi.spyOn(repo, "remove").mockRejectedValue({ code: "permission-denied" });
  await open();
  click("Delete Thank you.");
  await act(async () => click("Confirm delete"));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "access to this profile was removed",
  );
  expect(screen.queryByRole("button")).toBeNull();
});

it("keeps the draft and retries the new document if the field update after a rename fails", async () => {
  await open();
  const rename = vi.spyOn(repo, "renameCode");
  const update = vi
    .spyOn(repo, "update")
    .mockRejectedValueOnce(new Error("Connection lost"));
  click("Edit Thank you.");
  field("Phrase text", "Many thanks.");
  field(code, "q1");
  click("Save phrase");
  expect(screen.getByRole("alert")).toHaveTextContent("q1 is already in use");
  expect(rename).not.toHaveBeenCalled();
  field(code, "q5");
  await act(async () => click("Save phrase"));
  expect(screen.getByRole("alert")).toHaveTextContent("The code changed");
  expect(screen.queryByText("Saved")).toBeNull();
  await act(async () => click("Save phrase"));
  expect(rename).toHaveBeenCalledOnce();
  expect(update).toHaveBeenLastCalledWith("q5", { text: "Many thanks." });
  expect(repo.list().at(-1)).toMatchObject({ id: "q5", text: "Many thanks." });
});

it("lets a paired relative attach a photo on save and later remove it", async () => {
  const photo = "data:image/jpeg;base64,/9j/2Q==";
  const helper = await import("./phrasePhoto");
  vi.spyOn(helper, "resizePhoto").mockResolvedValue(photo);
  await open();
  click("Add phrase");
  field("Phrase text", "My headphones");
  await act(async () => fireEvent.change(screen.getByLabelText("Phrase photo"), {
    target: { files: [new File(["fixture"], "headphones.png", {type: "image/png"})] },
  }));
  expect(screen.getByAltText("Phrase preview")).toHaveAttribute("src", photo);
  expect(repo.list().some((p) => p.photo)).toBe(false);
  await act(async () => click("Save phrase"));
  expect(repo.list().find((p) => p.text === "My headphones")?.photo).toBe(photo);
  click("Edit My headphones");
  click("Remove photo");
  await act(async () => click("Save phrase"));
  expect(repo.list().find((p) => p.text === "My headphones")?.photo).toBeNull();
});

it("shows a help alert from a managed profile and lets the caregiver respond", async () => {
  const alerts = new InMemoryHelpAlerts();
  const watch = vi.spyOn(alerts, "watchProfile");
  await open(alerts);
  expect(watch).toHaveBeenCalledWith("owner", expect.any(Function), expect.any(Function));
  expect(screen.queryByText(/needs help/)).toBeNull();

  await act(() => alerts.raise());
  const banner = screen.getByRole("alert");
  expect(within(banner).getByText("Profile owner needs help")).toBeVisible();
  expect(within(banner).getByText(/just now/)).toBeVisible();

  click("I'm on my way");
  await act(async () => {});
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Profile owner's help alert was answered.")).toBeVisible();
});

it("keeps a newer help alert actionable while the older response fails", async () => {
  const alerts = new InMemoryHelpAlerts();
  const watch = vi.spyOn(alerts, "watchProfile");
  let rejectOlder!: (cause: Error) => void;
  const acknowledge = vi.spyOn(alerts, "acknowledge").mockImplementationOnce(
    () => new Promise<void>((_, reject) => { rejectOlder = reject; }),
  );
  await open(alerts);
  const onAlert = watch.mock.calls[0]![1];
  const raisedAt = Date.now();
  act(() => onAlert({ status: "active", raisedAt: raisedAt - 1000, pending: false }));
  click("I'm on my way");
  expect(acknowledge).toHaveBeenCalledWith("owner", raisedAt - 1000);
  expect(screen.getByRole("button", { name: "I'm on my way" })).toBeDisabled();

  act(() => onAlert({ status: "active", raisedAt, pending: false }));
  expect(screen.getByRole("button", { name: "I'm on my way" })).toBeEnabled();
  await act(async () => { rejectOlder(new Error("The alert changed")); });
  expect(screen.queryByText(/Could not send your reply/)).toBeNull();
});

it("shows a recoverable state when watching help alerts fails", async () => {
  const alerts = new InMemoryHelpAlerts();
  const service: HelpAlertService = alerts;
  const watch = vi.spyOn(service, "watchProfile");
  await open(alerts);
  act(() => watch.mock.calls[0]![2]?.(new Error("Disconnected")));
  expect(screen.getByText("Could not check help alerts for Profile owner.")).toBeVisible();
  click("Retry help alerts");
  expect(watch).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/Could not check help alerts/)).toBeNull();
  await act(() => alerts.raise());
  expect(screen.getByText("Profile owner needs help")).toBeVisible();
});
