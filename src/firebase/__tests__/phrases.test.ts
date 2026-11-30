import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import { FirestorePhraseRepo } from "../phrases";
import type { NewPhrase } from "../../contracts/phrase";

const sdk = vi.hoisted(() => {
  const timestamp = { toMillis: () => 1234 };
  const rows = new Map<string, Record<string, unknown>>();
  const snapshot = (id: string) => ({
    id,
    exists: () => rows.has(id),
    data: () => rows.get(id),
  });
  const batch = {
    get: vi.fn(async ({ id }) => snapshot(id)),
    set: vi.fn(({ id }, fields) => rows.set(id, fields)),
    delete: vi.fn(({ id }) => rows.delete(id)),
    update: vi.fn(),
    commit: vi.fn(),
  };
  return {
    rows,
    timestamp,
    snapshot,
    batch,
    collection: vi.fn(() => ({})),
    doc: vi.fn((_parent, id = "auto") => ({ id })),
    setDoc: vi.fn(batch.set),
    getDoc: vi.fn(async ({ id }) => snapshot(id)),
    runTransaction: vi.fn((_db, work) => work(batch)),
    updateDoc: vi.fn(),
    deleteDoc: vi.fn(),
    writeBatch: vi.fn(() => batch),
    serverTimestamp: () => timestamp,
    onSnapshot: vi.fn(),
    query: vi.fn(),
    orderBy: vi.fn(),
  };
});
vi.mock("firebase/firestore", () => sdk);
vi.mock("../client", () => ({ firebaseError: null, getFirebase: vi.fn() }));
const watchAuth = vi.hoisted(() => vi.fn());
vi.mock("firebase/auth", () => ({ onAuthStateChanged: watchAuth }));

const auth = { currentUser: { uid: "owner" } };
const repo = new FirestorePhraseRepo({} as Firestore, auth as Auth);
const input: NewPhrase = {
  text: "Example",
  category: "daily",
  pinned: false,
  displayOrder: 2,
};

beforeEach(() => {
  vi.clearAllMocks();
  sdk.rows.clear();
});

describe("Firestore phrase writes", () => {
  it.each([
    ["q0", "q0"],
    ["q99", "q99"],
    [undefined, "p_auto"],
  ])(
    "assigns %s the ID %s and returns the resolved server time",
    async (code, id) => {
      const phrase = await repo.create({ ...input, code });
      expect(sdk.collection).toHaveBeenCalledWith(
        {},
        "profiles",
        "owner",
        "phrases",
      );
      expect(phrase).toMatchObject({
        ...input,
        id,
        updatedAt: 1234,
        updatedBy: "owner",
      });
      const stored = sdk.rows.get(id!);
      expect(stored).toEqual({
        ...input,
        ...(code ? { code } : {}),
        updatedAt: sdk.timestamp,
        updatedBy: "owner",
      });
      if (!code) expect(stored).not.toHaveProperty("code");
    },
  );

  it.each(["", "q123", "Q2", "q1/x"])(
    "rejects invalid code %j before writing",
    async (code) => {
      await expect(repo.create({ ...input, code })).rejects.toThrow(
        /Invalid phrase code/,
      );
      await expect(repo.renameCode("q1", code)).rejects.toThrow(
        /Invalid phrase code/,
      );
      expect(sdk.runTransaction).not.toHaveBeenCalled();
      expect(sdk.rows.size).toBe(0);
    },
  );

  it("rejects an occupied destination for both create and rename", async () => {
    await repo.create({ ...input, code: "q1" });
    await repo.create({ ...input, code: "q2" });
    await expect(repo.create({ ...input, code: "q2" })).rejects.toThrow(
      /already used/,
    );
    await expect(repo.renameCode("q1", "q2")).rejects.toThrow(/already used/);
    expect([...sdk.rows.keys()]).toEqual(["q1", "q2"]);
    expect(sdk.batch.delete).not.toHaveBeenCalled();
  });

  it("moves all fields in one guarded delete/set batch and can clear the code", async () => {
    await repo.create({ ...input, code: "q1" });
    vi.clearAllMocks();
    const moved = await repo.renameCode("q1", "q2");
    expect(sdk.runTransaction).toHaveBeenCalledTimes(1);
    expect(sdk.batch.get.mock.calls).toEqual([[{ id: "q1" }], [{ id: "q2" }]]);
    expect(sdk.batch.delete).toHaveBeenCalledExactlyOnceWith({ id: "q1" });
    expect(sdk.batch.set).toHaveBeenCalledExactlyOnceWith(
      { id: "q2" },
      {
        ...input,
        code: "q2",
        updatedAt: sdk.timestamp,
        updatedBy: "owner",
      },
    );
    expect(moved).toEqual({
      ...input,
      code: "q2",
      id: "q2",
      updatedAt: 1234,
      updatedBy: "owner",
    });
    expect(await repo.renameCode("q2", null)).toEqual({
      ...input,
      id: "p_auto",
      updatedAt: 1234,
      updatedBy: "owner",
    });
    expect([...sdk.rows.keys()]).toEqual(["p_auto"]);
  });

  it("leaves an unchanged code alone and rejects a missing source", async () => {
    const previous = await repo.create({ ...input, code: "q1" });
    expect(await repo.renameCode("q1", "q1")).toEqual(previous);
    await expect(repo.renameCode("q8", "q2")).rejects.toThrow(/not found/);
    expect(sdk.batch.delete).not.toHaveBeenCalled();
  });

  it("updates and reorders with writer and time, and deletes by ID", async () => {
    await repo.update("q1", { pinned: true });
    expect(sdk.updateDoc).toHaveBeenCalledWith(
      { id: "q1" },
      {
        pinned: true,
        updatedAt: sdk.timestamp,
        updatedBy: "owner",
      },
    );
    await repo.reorder(["q2", "q1"]);
    expect(sdk.batch.update.mock.calls).toEqual(
      ["q2", "q1"].map((id, displayOrder) => [
        { id },
        { displayOrder, updatedAt: sdk.timestamp, updatedBy: "owner" },
      ]),
    );
    expect(sdk.batch.commit).toHaveBeenCalledOnce();
    await repo.remove("q1");
    expect(sdk.deleteDoc).toHaveBeenCalledWith({ id: "q1" });
  });

  it("emits cached query results in display order and detaches both listeners", async () => {
    const stopAuth = vi.fn();
    const stopSnapshot = vi.fn();
    watchAuth.mockImplementation((_auth, callback) => {
      callback(auth.currentUser);
      return stopAuth;
    });
    sdk.onSnapshot.mockImplementation((_q, _options, callback) => {
      callback({ docs: [sdk.snapshot("q1")], metadata: { fromCache: true } });
      return stopSnapshot;
    });
    const phrase = await repo.create({ ...input, code: "q1" });
    const listener = vi.fn();
    const stop = repo.subscribe(listener);
    expect(sdk.orderBy).toHaveBeenCalledWith("displayOrder");
    expect(listener).toHaveBeenLastCalledWith([phrase]);
    stop();
    expect(stopAuth).toHaveBeenCalledOnce();
    expect(stopSnapshot).toHaveBeenCalledOnce();
  });
});

describe("Offline phrase subscriptions", () => {
  function watch(repository: FirestorePhraseRepo) {
    watchAuth.mockImplementation((_auth, callback) => {
      callback(auth.currentUser);
      return vi.fn();
    });
    sdk.onSnapshot.mockReset().mockReturnValue(vi.fn());
    const listener = vi.fn();
    const error = vi.fn();
    const stop = repository.subscribe(listener, error);
    const [, , snapshot, fail] = sdk.onSnapshot.mock.lastCall!;
    return { listener, error, stop, snapshot, fail };
  }

  function empty(fromCache: boolean) {
    return {
      empty: true,
      docs: [],
      metadata: { fromCache },
      docChanges: () => [],
    };
  }

  it("keeps the built-in board until the server confirms an empty profile", () => {
    const { listener, snapshot, stop } = watch(repo);
    snapshot(empty(true));
    expect(listener).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ text: "I need help." })]),
    );
    const calls = listener.mock.calls.length;
    snapshot(empty(true));
    expect(listener).toHaveBeenCalledTimes(calls);
    snapshot(empty(false));
    expect(listener).toHaveBeenLastCalledWith([]);
    snapshot(empty(true));
    expect(listener).toHaveBeenCalledTimes(calls + 1);
    stop();
  });

  it("preserves the approved list, including its shortcut, through an offline transition", async () => {
    const phrase = await repo.create({ ...input, code: "q1" });
    const { listener, snapshot, fail, error, stop } = watch(repo);
    const saved = {
      docs: [sdk.snapshot("q1")],
      empty: false,
      docChanges: () => [],
    };
    snapshot({ ...saved, metadata: { fromCache: false } });
    const calls = listener.mock.calls.length;
    snapshot({ ...saved, metadata: { fromCache: true } });
    const cause = new Error("Cannot load phrases");
    fail(cause);
    expect(error).toHaveBeenCalledWith(cause);
    expect(listener).toHaveBeenCalledTimes(calls);
    expect(listener).toHaveBeenLastCalledWith([phrase]);
    stop();
  });

  it("provides an owner fallback on initial sync failure and keeps the caregiver editor scoped", () => {
    const cause = new Error("Cannot load phrases");
    const owner = watch(repo);
    owner.fail(cause);
    expect(owner.listener).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ text: "I need help." })]),
    );
    expect(owner.error).toHaveBeenCalledWith(cause);
    owner.stop();

    const paired = watch(new FirestorePhraseRepo({} as Firestore, auth as Auth, "paired"));
    paired.snapshot(empty(true));
    paired.fail(cause);
    expect(paired.listener.mock.calls).toEqual([[[]], [[]]]);
    expect(paired.error).toHaveBeenCalledWith(cause);
    paired.stop();
  });
});
