import { act, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderScreen } from "../../layout/testScreen";
import { revokeCaregiver } from "../../../firebase/pairing/invites";

vi.mock("../../../firebase/hooks", async (original) => ({
  ...(await original<typeof import("../../../firebase/hooks")>()),
  useAuth: () => ({ user: { uid: "owner" } }),
}));
vi.mock("../../../firebase/client", async (original) => ({
  ...(await original<typeof import("../../../firebase/client")>()),
  getFirebase: () => ({ db: {} }),
}));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  query: vi.fn(),
  collection: vi.fn(),
  where: vi.fn(),
  onSnapshot: (_query: unknown, next: (snapshot: unknown) => void) => {
    next({ docs: [{ id: "first" }, { id: "second" }] });
    return () => {};
  },
}));
vi.mock("../../../firebase/pairing/invites", async (original) => ({
  ...(await original<typeof import("../../../firebase/pairing/invites")>()),
  revokeCaregiver: vi.fn(async () => {}),
}));

it("routes the visible caregiver actions and Back through one gaze section", async () => {
  const { selection } = await renderScreen(
    "/settings?section=Active+caregivers",
    { inputMethod: "gaze" },
  );
  async function select(label: string) {
    const targets = selection.getTargets();
    expect(targets.length).toBeLessThanOrEqual(4);
    expect(new Set(targets.map((target) => target.sectionId)).size).toBe(1);
    const target = targets.find((item) => item.label === label)!;
    await act(async () => {
      selection.focus(target.id);
      expect(selection.confirm("gaze")).toBe(true);
    });
  }
  await select("Next caregiver");
  expect(screen.getByText(/2 of 2/)).toBeVisible();
  // Move back out of the question without revoking anyone.
  await select("Back");
  expect(revokeCaregiver).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "Caregivers" })).toBeVisible();
});
