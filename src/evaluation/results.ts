import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { z } from "zod";
import { fixtureVersion, items } from "./fixture";
import { routes, score, summarize, type Route, type Run } from "./metrics";

const rowSchema = z.object({
  id: z.string(),
  suggestions: z.array(z.string()).max(4),
  latencyMs: z.number().nonnegative(),
  source: z.enum(["ON_DEVICE", "IN_CLOUD"]).nullable(),
  error: z.literal("invalid-output").nullable(),
  review: z.number().int().min(-1).max(3).nullable(),
});
const runSchema = z.object({
  route: z.enum(["ONLY_ON_DEVICE", "ONLY_IN_CLOUD"]),
  model: z.string(),
  startedAt: z.string(),
  status: z.enum(["complete", "stopped", "interrupted"]),
  reason: z.string().nullable(),
  rows: z.array(rowSchema).max(items.length),
});

export type SavedRuns = Partial<Record<Route, Run>>;

function key(route: Route) {
  return `evaluation.v2.fixture-only.testset-${fixtureVersion}.${route}`;
}

interface ResultsDB extends DBSchema {
  runs: { key: string; value: Run };
}

// EvaluationRepo holds text-free usage events. Fixture predictions live in
// their own device-local store, so they cannot enter the usage event stream.
let dbPromise: Promise<IDBPDatabase<ResultsDB>> | undefined;
function database() {
  dbPromise ??= openDB<ResultsDB>("communication-assistant-evaluation", 1, {
    upgrade(db) {
      db.createObjectStore("runs");
    },
  }).catch((err: unknown) => {
    dbPromise = undefined;
    throw err;
  });
  return dbPromise;
}

export async function readRuns(): Promise<{
  runs: SavedRuns;
  warning: string;
}> {
  const runs: SavedRuns = {};
  let warning = "";
  for (const route of routes) {
    try {
      const data = await (await database()).get("runs", key(route));
      if (data === undefined) continue;
      const run = runSchema.parse(data);
      if (
        run.route !== route ||
        run.rows.some((row, i) => row.id !== items[i]?.id) ||
        (run.status === "complete" && run.rows.length !== items.length)
      ) {
        throw new Error("Incompatible results");
      }
      runs[route] = run;
    } catch {
      warning = "Some local results could not be read.";
    }
  }
  return { runs, warning };
}

export async function saveRun(run: Run, reviewedId?: string) {
  const tx = (await database()).transaction("runs", "readwrite");
  const id = key(run.route);
  const write = tx.store.get(id).then(async (current) => {
    // A slow run or a review open in another tab cannot replace a newer run.
    if (current && current.startedAt > run.startedAt) return false;
    let next = run;
    if (reviewedId && current?.startedAt === run.startedAt) {
      const reviewed = run.rows.find((row) => row.id === reviewedId)!;
      next = {
        ...current,
        rows: current.rows.map((row) =>
          row.id === reviewedId ? reviewed : row,
        ),
      };
    }
    await tx.store.put(next, id);
    return true;
  });
  const [saved] = await Promise.all([write, tx.done]);
  return saved;
}

export function exportResults(runs: SavedRuns) {
  return {
    fixture: "docs/eval/testset.json",
    fixtureVersion,
    totalItems: items.length,
    runs: routes.flatMap((route) => {
      const run = runs[route];
      if (!run) return [];
      return [
        {
          ...run,
          summary: summarize(run, items),
          rows: run.rows.map((row) => {
            const item = items.find((i) => i.id === row.id)!;
            const { review, ...measurement } = row;
            const humanReview =
              review === null
                ? null
                : {
                    accepted: review >= 0,
                    candidateRank: review >= 0 ? review + 1 : null,
                  };
            return { ...measurement, item, ...score(item, row), humanReview };
          }),
        },
      ];
    }),
  };
}
