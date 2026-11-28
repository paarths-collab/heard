import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fixtureVersion, items } from "../../../evaluation/fixture";
import type { Route, Run } from "../../../evaluation/metrics";
import { readRuns, saveRun } from "../../../evaluation/results";
import {
  cloudAllowed,
  createEvaluationAI,
  runEvaluation,
} from "../../../evaluation/runner";
import { AccountLifetimeContext, useServices } from "../../services/ServicesProvider";
import { useKeyboardPreferences } from "../Keyboard/useKeyboardPreferences";
import { Page, Panel } from "../Settings/Panel";
import { Readiness, Usage } from "./Usage";
import { Results } from "./Results";
import styles from "./dashboard.module.css";

const modes = {
  private: "Private",
  smartHybrid: "Smart Hybrid",
  cloudEnhanced: "Cloud Enhanced",
};

export default function AIDashboard() {
  const prefs = useKeyboardPreferences();
  const services = useServices();
  const accountLifetime = useContext(AccountLifetimeContext);
  const navigate = useNavigate();
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof readRuns>>>();
  useEffect(() => {
    let live = true;
    void readRuns().then((data) => {
      if (live) setSaved(data);
    });
    return () => {
      live = false;
    };
  }, []);
  const [results, setResults] = useState(false);
  const [running, setRunning] = useState<Route>();
  const [count, setCount] = useState(0);
  const [notice, setNotice] = useState("");
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(
    () => () => {
      controller.current?.abort();
      controller.current = undefined;
    },
    [],
  );

  async function save(run: Run, reviewedId?: string) {
    // Keep reviews and export usable immediately, even if device storage fails.
    setSaved((prev) => ({
      runs: { ...prev?.runs, [run.route]: run },
      warning: prev?.warning ?? "",
    }));
    let warning = "";
    try {
      if (!(await saveRun(run, reviewedId))) {
        warning =
          "A newer run is saved for this route. You can still export this run here.";
      }
    } catch {
      warning =
        "Device storage unavailable. Export these results before leaving.";
    }
    if (warning) setSaved((prev) => ({ runs: prev?.runs ?? {}, warning }));
  }

  async function start(route: Route) {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setRunning(route);
    setCount(0);
    setNotice("");
    try {
      const ai = createEvaluationAI(route, services, accountLifetime);
      const run = await runEvaluation(
        route,
        items,
        ai,
        request.signal,
        setCount,
      );
      if (controller.current !== request) return;
      if (run.rows.length) await save(run);
      setNotice(
        `Run ${run.status} · ${run.rows.length}/${items.length} items. ${run.reason ?? ""}`,
      );
    } catch {
      if (controller.current === request)
        setNotice("Could not start evaluation. Retry the run.");
    } finally {
      if (controller.current === request) {
        controller.current = undefined;
        setRunning(undefined);
      }
    }
  }

  if (!prefs || !saved)
    return (
      <>
        <h1>AI Dashboard</h1>
        <p role="status">Opening dashboard…</p>
      </>
    );
  return (
    <Page
      title="AI Dashboard"
      prefs={prefs}
      leave={{ label: "Home", run: () => navigate("/") }}
    >
      <div className={styles.dashboard}>
        {results ? (
          <Results
            runs={saved.runs}
            save={save}
            back={() => setResults(false)}
          />
        ) : (
          <>
            {running ? (
              <Panel
                title="Evaluation in progress"
                hideNavigation
                actions={[
                  { label: "Stop run", run: () => controller.current?.abort() },
                ]}
                notice={`${running === "ONLY_ON_DEVICE" ? "Device" : "Cloud"} · ${count}/${items.length} items scored`}
              >
                <progress
                  aria-label="Fixture progress"
                  value={count}
                  max={items.length}
                />
              </Panel>
            ) : (
              <Panel
                title="Evaluation"
                actions={[
                  {
                    label: "Run on device",
                    run: () => void start("ONLY_ON_DEVICE"),
                  },
                  {
                    label: "Run in cloud",
                    disabled: !cloudAllowed(prefs),
                    run: () => void start("ONLY_IN_CLOUD"),
                  },
                  { label: "View results", run: () => setResults(true) },
                ]}
                notice={notice}
              >
                <p>
                  Test set v{fixtureVersion} · {items.length} fictional items.
                  Each run replaces the latest scored run for that route.
                </p>
                <p>
                  {cloudAllowed(prefs)
                    ? "A cloud run sends the fixture inputs to the cloud model."
                    : "Cloud runs require cloud text consent and a cloud-enabled mode in Settings."}
                </p>
              </Panel>
            )}
            <p>Privacy mode · {modes[prefs.privacyMode]}</p>
            <Usage />
            <Readiness prefs={prefs} />
          </>
        )}
        {saved.warning && <p role="alert">{saved.warning}</p>}
      </div>
    </Page>
  );
}
