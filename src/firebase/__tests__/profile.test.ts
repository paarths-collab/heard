import { beforeEach, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import { InMemoryPreferencesRepo } from "../../contracts/fakes";
import { ensureCommunicatorProfile } from "../profile";

const sdk = vi.hoisted(() => {
  const batch = { get: vi.fn(), set: vi.fn() };
  let autoId = 0;
  return {
    auth: { currentUser: { uid: "owner" } },
    db: { path: "" },
    batch,
    runTransaction: vi.fn((_db, work) => work(batch)),
    serverTimestamp: () => "server time",
    collection: (parent: { path: string }, id: string) => ({
      path: parent.path + "/" + id,
    }),
    doc: (parent: { path: string }, ...segments: string[]) => {
      const id = segments[segments.length - 1] ?? String(++autoId);
      return {
        id,
        path: [parent.path, ...(segments.length ? segments : [id])].join("/"),
      };
    },
  };
});
vi.mock("firebase/firestore", () => sdk);
vi.mock("../client", () => ({ getFirebase: () => sdk }));
const user = { uid: "owner", displayName: "Test Owner" } as User;

beforeEach(() => {
  vi.clearAllMocks();
  sdk.batch.get.mockResolvedValue({ exists: () => false });
});

it("creates one profile and six pinned seeds atomically, then remembers the profile", async () => {
  const prefs = new InMemoryPreferencesRepo({
    displayName: "Sam",
    nameAliases: ["Sammy"],
  });
  await expect(ensureCommunicatorProfile(user, prefs)).resolves.toBe("owner");
  expect(sdk.runTransaction).toHaveBeenCalledTimes(1);
  const [profile, ...seeds] = sdk.batch.set.mock.calls;
  expect(profile).toEqual([
    { id: "owner", path: "/profiles/owner" },
    {
      ownerUid: "owner",
      displayName: "Sam",
      nameAliases: ["Sammy"],
      language: "en",
      createdAt: "server time",
    },
  ]);
  expect(seeds).toHaveLength(6);
  const ids = seeds.map(([ref]) => ref.id);
  expect(ids.slice(0, 4)).toEqual(["q1", "q2", "q3", "q4"]);
  expect(ids.slice(4)).toEqual([
    expect.stringMatching(/^p_/),
    expect.stringMatching(/^p_/),
  ]);
  expect(new Set(ids).size).toBe(6);
  expect(seeds.slice(4).map(([, p]) => p.text)).toEqual(["Yes", "No"]);
  seeds.forEach(([ref, p], displayOrder) => {
    expect(ref.path).toBe("/profiles/owner/phrases/" + ref.id);
    expect(p).toMatchObject({
      category: "essentials",
      pinned: true,
      displayOrder,
      updatedBy: "owner",
      updatedAt: "server time",
    });
  });
  expect((await prefs.get()).profileId).toBe("owner");
});

it("reuses an existing owner profile and preserves edited or removed seeds", async () => {
  sdk.batch.get.mockResolvedValue({ exists: () => true, get: () => "owner" });
  const prefs = new InMemoryPreferencesRepo();
  await ensureCommunicatorProfile(user, prefs);
  expect(sdk.batch.set).not.toHaveBeenCalled();
  expect((await prefs.get()).profileId).toBe("owner");
});

it("does not persist a profile pointer after a failed transaction", async () => {
  sdk.batch.get.mockRejectedValue(new Error("permission-denied"));
  const prefs = new InMemoryPreferencesRepo();
  await expect(ensureCommunicatorProfile(user, prefs)).rejects.toThrow(
    "permission-denied",
  );
  expect((await prefs.get()).profileId).toBeNull();
});
