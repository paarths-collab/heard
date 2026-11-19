import { useState } from "react";
import { items } from "../../../evaluation/fixture";
import {
  routes,
  score,
  summarize,
  type Route,
  type Run,
} from "../../../evaluation/metrics";
import { exportResults, type SavedRuns } from "../../../evaluation/results";
import { modelNames } from "../../../evaluation/runner";
import { Panel } from "../Settings/Panel";
import { ms, number } from "./Usage";
import styles from "./dashboard.module.css";

function hitRate({ hits, total }: { hits: number; total: number }) {
  if (!total) return "—";
  const percent = (100 * hits) / total;
  return (
    <>
      <span>
        {hits}/{total} ({number(percent)}%)
      </span>
      <span className={styles.bar} aria-hidden="true">
        <span style={{ width: percent + "%" }} />
      </span>
    </>
  );
}

function Summary({ runs }: { runs: SavedRuns }) {
  function values(run?: Run) {
    if (!run) return null;
    const s = summarize(run, items);
    return [
      run.status + " · " + run.rows.length + "/" + items.length,
      hitRate(s.replies),
      hitRate(s.abbreviations),
      ms(s.medianMs),
      ms(s.p95Ms),
      number(s.spelling),
      number(s.best),
      number(s.saved),
      number(s.selectionsPerMessage),
    ];
  }
  const [device, cloud] = routes.map((route) => values(runs[route]));
  return (
    <table>
      <caption>Latest measured runs</caption>
      <thead>
        <tr>
          <th scope="col">Metric</th>
          <th scope="col">
            {runs.ONLY_ON_DEVICE?.model ?? modelNames.ONLY_ON_DEVICE}
          </th>
          <th scope="col">
            {runs.ONLY_IN_CLOUD?.model ?? modelNames.ONLY_IN_CLOUD}
          </th>
        </tr>
      </thead>
      <tbody>
        {[
          "Run status",
          "Reply hits",
          "Abbreviation hits",
          "Median latency",
          "95th percentile latency",
          "Spelling selections",
          "Best-path selections",
          "Selections saved",
          "Best-path selections per message",
        ].map((label, i) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{device?.[i] ?? (i === 0 ? "No run" : "—")}</td>
            <td>{cloud?.[i] ?? (i === 0 ? "No run" : "—")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultTable({ run }: { run: Run }) {
  return (
    <div className={styles.scroll}>
      <table>
        <caption>
          {run.model} · {run.startedAt} · {run.status}
        </caption>
        <thead>
          <tr>
            {[
              "Item",
              "Top four suggestions",
              "Outcome",
              "Latency",
              "Spelling",
              "Best path",
            ].map((title) => (
              <th scope="col" key={title}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {run.rows.map((row) => {
            const item = items.find((i) => i.id === row.id)!;
            const s = score(item, row);
            let outcome = "Miss";
            if (s.rank) outcome = "Matched at #" + s.rank;
            else if (row.error) outcome = "Invalid output";
            else if (s.reviewable)
              outcome =
                row.review === null
                  ? "Awaiting review"
                  : s.hit
                    ? "Accepted #" + (row.review + 1)
                    : "Rejected";
            return (
              <tr key={row.id}>
                <th scope="row">
                  {item.id} ·{" "}
                  {item.kind === "reply"
                    ? item.question
                    : item.abbreviation + " → " + item.target}
                </th>
                <td>
                  {row.suggestions.length ? (
                    <ol>
                      {row.suggestions.map((text, i) => (
                        <li key={i}>{text}</li>
                      ))}
                    </ol>
                  ) : (
                    "—"
                  )}
                </td>
                <td>{outcome}</td>
                <td>{ms(row.latencyMs)}</td>
                <td>{s.spelling}</td>
                <td>{s.best}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Review({
  run,
  save,
  back,
}: {
  run: Run;
  save: (run: Run, reviewedId: string) => void;
  back: () => void;
}) {
  const candidates = run.rows.flatMap((row) => {
    const item = items.find((i) => i.id === row.id)!;
    return item.kind === "reply" && score(item, row).reviewable
      ? [{ row, item }]
      : [];
  });
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      candidates.findIndex(({ row }) => row.review === null),
    ),
  );
  const { row, item } = candidates[index]!;
  function next() {
    if (index + 1 < candidates.length) setIndex(index + 1);
    else back();
  }
  function decide(review: number) {
    save(
      {
        ...run,
        rows: run.rows.map((r) => (r.id === row.id ? { ...r, review } : r)),
      },
      row.id,
    );
    next();
  }
  return (
    <Panel
      key={row.id}
      title={`Review reply ${index + 1} of ${candidates.length}`}
      actions={[
        ...row.suggestions.map((text, i) => ({
          label: "Accept · " + text,
          run: () => decide(i),
        })),
        { label: "None acceptable", run: () => decide(-1) },
        { label: "Skip", run: next },
      ]}
      back={{ label: "Back to results", run: back }}
    >
      <p>
        {item.context.join(" ")} {item.question}
      </p>
      <p>Fixture answers · {item.acceptableReplies.join(" / ")}</p>
      <p>
        {row.review === null
          ? "Awaiting review"
          : row.review < 0
            ? "Reviewed · none acceptable"
            : "Accepted · " + row.suggestions[row.review]}
      </p>
    </Panel>
  );
}

export function Results({
  runs,
  save,
  back,
}: {
  runs: SavedRuns;
  save: (run: Run, reviewedId: string) => void;
  back: () => void;
}) {
  const [route, setRoute] = useState<Route>();
  const [reviewing, setReviewing] = useState(false);
  const [warning, setWarning] = useState("");
  function download() {
    try {
      const blob = new Blob([JSON.stringify(exportResults(runs), null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "evaluation-results.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setWarning("Could not download results. Retry the export.");
    }
  }
  const run = route && runs[route];
  if (run && reviewing)
    return <Review run={run} save={save} back={() => setReviewing(false)} />;
  if (run) {
    const reviewable = run.rows.some(
      (row) =>
        score(
          items.find((i) => i.id === row.id)!,
          row,
        ).reviewable,
    );
    return (
      <>
        <Panel
          title="Item results"
          actions={[
            {
              label: "Review unmatched replies",
              disabled: !reviewable,
              run: () => setReviewing(true),
            },
          ]}
          back={{ label: "Back to comparison", run: () => setRoute(undefined) }}
        />
        {run.reason && <p>{run.reason}</p>}
        <ResultTable run={run} />
      </>
    );
  }
  return (
    <>
      <Panel
        title="Compare routes"
        actions={[
          ...routes.map((r) => ({
            label:
              (r === "ONLY_ON_DEVICE" ? "Device" : "Cloud") + " item results",
            disabled: !runs[r],
            run: () => setRoute(r),
          })),
          {
            label: "Export JSON",
            disabled: !Object.keys(runs).length,
            run: download,
          },
        ]}
        back={{ label: "Back", run: back }}
        notice={warning}
      />
      <Summary runs={runs} />
      <p>
        Rates use scored items. Unmatched replies count as misses until accepted
        in review. A miss uses full spelling. A hit uses one pick, plus typing
        the initials for an abbreviation.
      </p>
    </>
  );
}
