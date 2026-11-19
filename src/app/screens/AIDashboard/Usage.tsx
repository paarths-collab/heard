import { useEffect, useState } from "react";
import { collection, onSnapshot, query, limit } from "firebase/firestore";
import { getFirebase } from "../../../firebase/client";
import { useAuth } from "../../../firebase/hooks";
import type { LocalPreferences } from "../../../contracts";
import { usage } from "../../../evaluation/metrics";
import { useServices } from "../../services/ServicesProvider";

export const number = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export const ms = (n: number | null) => (n === null ? "—" : number(n) + " ms");

const sourceLabels: Record<string, string> = {
  ON_DEVICE: "Device AI requests",
  IN_CLOUD: "Cloud AI text requests",
  "cloud-audio": "Cloud audio transcriptions",
  "local-speech": "Local speech transcriptions",
};

export function Usage() {
  const { evaluation, events } = useServices();
  const [data, setData] = useState<ReturnType<typeof usage> | null>();
  useEffect(() => {
    let revision = 0;
    function refresh() {
      const current = ++revision;
      void evaluation.list().then(
        (records) => {
          if (current === revision) setData(usage(records));
        },
        () => {
          if (current === revision) setData(null);
        },
      );
    }
    refresh();
    // The storage bridge starts its append on the same event. Read after dispatch.
    let timer: ReturnType<typeof setTimeout>;
    const stop = events.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 0);
    });
    return () => {
      revision++;
      clearTimeout(timer);
      stop();
    };
  }, [evaluation, events]);
  return (
    <section>
      <h2>Recorded usage</h2>
      {data ? (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Count</th>
                <th scope="col">Median</th>
                <th scope="col">95th percentile</th>
              </tr>
            </thead>
            <tbody>
              {data.sources.map((s) => (
                <tr key={s.source}>
                  <th scope="row">{sourceLabels[s.source]}</th>
                  <td>{s.count}</td>
                  <td>{ms(s.medianMs)}</td>
                  <td>{ms(s.p95Ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Saved-phrase responses · {data.savedPhrases}</p>
          <p>
            Selections per completed message ·{" "}
            {number(data.selectionsPerMessage)} ({data.messages} messages)
          </p>
        </>
      ) : (
        <p>
          {data === null
            ? "Local usage records unavailable."
            : "Reading local usage…"}
        </p>
      )}
    </section>
  );
}

function CachedPhrases() {
  const { user, loading, error } = useAuth();
  const uid = user?.uid;
  const [cache, setCache] = useState<{ uid: string; status: string }>();
  useEffect(() => {
    if (!uid) return;
    const phrases = collection(getFirebase().db, "profiles", uid, "phrases");
    return onSnapshot(
      query(phrases, limit(1)),
      { source: "cache" },
      (snapshot) =>
        setCache({
          uid,
          status: snapshot.empty ? "No saved phrases cached" : "Cached",
        }),
      () => setCache({ uid, status: "Could not read cache" }),
    );
  }, [uid]);
  if (!uid)
    return (
      <>
        {loading
          ? "Checking…"
          : error
            ? "Cache unavailable"
            : "Sign in to check saved phrases"}
      </>
    );
  return <>{cache?.uid === uid ? cache.status : "Checking…"}</>;
}

export function Readiness({ prefs }: { prefs: LocalPreferences }) {
  const { ai, speech } = useServices();
  const [model, setModel] = useState(ai.status);
  const [voice, setVoice] = useState("Checking…");
  const [worker, setWorker] = useState(
    Boolean(navigator.serviceWorker?.controller),
  );
  useEffect(() => ai.onStatusChange(setModel), [ai]);
  useEffect(() => {
    let live = true;
    function refresh() {
      void speech.voices().then(
        (voices) => {
          const selected = prefs.voiceId
            ? voices.find((v) => v.id === prefs.voiceId)
            : voices.find((v) => v.localService);
          if (live)
            setVoice(
              selected?.offlineVerified
                ? selected.name + " · verified"
                : "No offline verification for selected voice",
            );
        },
        () => {
          if (live) setVoice("Could not check voices");
        },
      );
    }
    refresh();
    const synth = globalThis.speechSynthesis;
    synth?.addEventListener("voiceschanged", refresh);
    return () => {
      live = false;
      synth?.removeEventListener("voiceschanged", refresh);
    };
  }, [prefs.voiceId, speech]);
  useEffect(() => {
    const workers = navigator.serviceWorker;
    const update = () => setWorker(Boolean(workers?.controller));
    workers?.addEventListener("controllerchange", update);
    return () => workers?.removeEventListener("controllerchange", update);
  }, []);
  return (
    <section>
      <h2>Offline readiness</h2>
      <dl>
        <dt>Local model</dt>
        <dd>{model}</dd>
        <dt>Offline-verified voice</dt>
        <dd>{voice}</dd>
        <dt>Service worker</dt>
        <dd>{worker ? "Ready" : "No worker controlling this page"}</dd>
        <dt>Saved phrases</dt>
        <dd>
          <CachedPhrases />
        </dd>
      </dl>
    </section>
  );
}
