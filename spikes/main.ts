// T02 spike page. Dev only, never shipped. Calls Firebase AI Logic directly.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  Schema,
  type GenerativeModel,
} from "firebase/ai";
import testset from "../docs/eval/testset.json";
import {
  ABBREVIATION_SYSTEM,
  abbreviationPrompt,
  REPLY_SYSTEM,
  replyPrompt,
  SUGGESTIONS_JSON_SCHEMA,
  TRANSCRIBE_PROMPT,
} from "./prompts";
import { isHit, normalise, parseSuggestions, percentile, wordErrorRate } from "./scoring";

type Mode = (typeof InferenceMode)[keyof typeof InferenceMode];

const env = import.meta.env;
const CLOUD_MODEL: string = env.VITE_CLOUD_MODEL || "gemini-4-hydrogen";
const USER_NAME = "Sam";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

function log(message: string): void {
  const line = `[${new Date().toISOString().slice(11, 23)}] ${message}`;
  $("log").textContent += line + "\n";
  console.log(line);
}

function errorText(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: string }).code;
    return `${err.name}${code ? ` (${code})` : ""}: ${err.message}`;
  }
  return String(err);
}

// ---------- Firebase setup ----------

if (env.VITE_APPCHECK_DEBUG === "true") {
  // The SDK prints a debug token to the console. Register it in the Firebase console.
  // Never commit that token.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
});

try {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || "debug-only"),
    isTokenAutoRefreshEnabled: true,
  });
  log(`App Check initialised (debug provider: ${env.VITE_APPCHECK_DEBUG === "true"})`);
} catch (err) {
  log(`App Check init failed: ${errorText(err)}`);
}

const ai = getAI(app, { backend: new GoogleAIBackend() });

const cloudSchema = Schema.object({
  properties: { suggestions: Schema.array({ items: Schema.string() }) },
});

function textModel(mode: Mode, structured: boolean): GenerativeModel {
  return getGenerativeModel(ai, {
    mode,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: "text", languages: ["en"] }],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      },
      promptOptions: structured ? { responseConstraint: SUGGESTIONS_JSON_SCHEMA } : {},
    },
    inCloudParams: {
      model: CLOUD_MODEL,
      generationConfig: structured
        ? { responseMimeType: "application/json", responseSchema: cloudSchema, temperature: 0.4 }
        : { temperature: 0.4 },
    },
  });
}

// One instance per mode, created lazily; the device instance is shared so readiness carries over.
const models = new Map<string, GenerativeModel>();
function model(mode: Mode): GenerativeModel {
  const structured = $<HTMLInputElement>("structured").checked;
  const key = `${mode}:${structured}`;
  let m = models.get(key);
  if (!m) {
    m = textModel(mode, structured);
    models.set(key, m);
  }
  return m;
}

// ---------- Readiness ----------

async function showAvailability(): Promise<void> {
  const lm = (globalThis as { LanguageModel?: { availability: (o?: object) => Promise<string> } }).LanguageModel;
  if (!lm) {
    $("availability").textContent = "LanguageModel API not present in this browser";
    return;
  }
  try {
    $("availability").textContent = `LanguageModel.availability(): ${await lm.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    })}`;
  } catch (err) {
    $("availability").textContent = `availability() threw ${errorText(err)}`;
  }
}

$("ready").addEventListener("click", async () => {
  const progress = $<HTMLProgressElement>("progress");
  const started = performance.now();
  log("initializeDeviceModel() started");
  try {
    await model(InferenceMode.ONLY_ON_DEVICE).initializeDeviceModel((value) => {
      progress.value = value;
      $("progress-text").textContent = `${Math.round(value * 100)}%`;
    });
    progress.value = 1;
    $("progress-text").textContent = "ready";
    log(`initializeDeviceModel() resolved in ${Math.round(performance.now() - started)} ms`);
  } catch (err) {
    $("progress-text").textContent = "failed";
    log(`initializeDeviceModel() failed: ${errorText(err)}`);
  }
  await showAvailability();
});

// ---------- Single requests ----------

interface CallResult {
  text: string;
  ms: number;
  source: string;
}

async function call(mode: Mode, prompt: string): Promise<CallResult> {
  const started = performance.now();
  const result = await model(mode).generateContent(prompt);
  const ms = performance.now() - started;
  return { text: result.response.text(), ms, source: String(result.response.inferenceSource ?? "unknown") };
}

async function single(mode: Mode, label: string): Promise<void> {
  const q = testset.questions[0]!;
  const prompt = `${REPLY_SYSTEM}\n\n${replyPrompt(q.question, q.context, USER_NAME)}`;
  log(`${label}: navigator.onLine=${navigator.onLine}, mode=${mode}`);
  try {
    const r = await call(mode, prompt);
    log(`${label}: OK in ${Math.round(r.ms)} ms, inferenceSource=${r.source}, text=${r.text}`);
  } catch (err) {
    log(`${label}: FAILED ${errorText(err)}`);
  }
}

$("offline").addEventListener("click", () => void single(InferenceMode.ONLY_ON_DEVICE, "Offline test"));
$("fallback").addEventListener("click", () => void single(InferenceMode.PREFER_ON_DEVICE, "Fallback test"));

// ---------- Evaluation run ----------

interface ItemResult {
  id: string;
  kind: "reply" | "abbreviation";
  hit: boolean;
  jsonOk: boolean;
  fenced: boolean;
  ms: number;
  source: string;
  suggestions: string[];
  raw: string;
  error?: string;
}

async function runEval(mode: Mode, label: string): Promise<void> {
  const out = $("results");
  const items: ItemResult[] = [];
  out.textContent = `Running ${label}...`;
  log(`Eval ${label} started (structured=${$<HTMLInputElement>("structured").checked})`);

  const jobs = [
    ...testset.questions.map((q) => ({
      id: q.id,
      kind: "reply" as const,
      prompt: `${REPLY_SYSTEM}\n\n${replyPrompt(q.question, q.context, USER_NAME)}`,
      check: (s: string[]) => isHit(s, q.acceptableReplies),
    })),
    ...testset.abbreviations.map((a) => ({
      id: a.id,
      kind: "abbreviation" as const,
      prompt: `${ABBREVIATION_SYSTEM}\n\n${abbreviationPrompt(a.abbreviation)}`,
      check: (s: string[]) => s.slice(0, 4).some((x) => normalise(x) === normalise(a.target)),
    })),
  ];

  for (const job of jobs) {
    try {
      const r = await call(mode, job.prompt);
      const parsed = parseSuggestions(r.text);
      items.push({
        id: job.id,
        kind: job.kind,
        hit: job.check(parsed.suggestions),
        jsonOk: parsed.jsonOk,
        fenced: parsed.fenced,
        ms: r.ms,
        source: r.source,
        suggestions: parsed.suggestions,
        raw: r.text,
      });
    } catch (err) {
      items.push({
        id: job.id,
        kind: job.kind,
        hit: false,
        jsonOk: false,
        fenced: false,
        ms: Number.NaN,
        source: "error",
        suggestions: [],
        raw: "",
        error: errorText(err),
      });
      log(`${job.id}: ${errorText(err)}`);
    }
    out.textContent = `Running ${label}... ${items.length}/${jobs.length}`;
  }

  const ok = items.filter((i) => !i.error);
  const latencies = ok.map((i) => i.ms);
  const rate = (kind: ItemResult["kind"]) => {
    const all = items.filter((i) => i.kind === kind);
    return `${all.filter((i) => i.hit).length}/${all.length}`;
  };
  const summary = {
    label,
    mode,
    cloudModel: CLOUD_MODEL,
    structured: $<HTMLInputElement>("structured").checked,
    when: new Date().toISOString(),
    userAgent: navigator.userAgent,
    replyHits: rate("reply"),
    abbreviationHits: rate("abbreviation"),
    latencyMedianMs: Math.round(percentile(latencies, 50)),
    latencyP95Ms: Math.round(percentile(latencies, 95)),
    jsonOk: `${ok.filter((i) => i.jsonOk).length}/${ok.length}`,
    fenced: ok.filter((i) => i.fenced).length,
    errors: items.length - ok.length,
    sources: [...new Set(items.map((i) => i.source))],
  };
  const report = { summary, items };
  out.textContent = JSON.stringify(report, null, 2);
  log(`Eval ${label} done: ${JSON.stringify(summary)}`);

  const link = $<HTMLAnchorElement>("download");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
  link.download = `t02-${label}-${Date.now()}.json`;
  link.hidden = false;
}

$("eval-device").addEventListener("click", () => void runEval(InferenceMode.ONLY_ON_DEVICE, "on-device"));
$("eval-cloud").addEventListener("click", () => void runEval(InferenceMode.ONLY_IN_CLOUD, "cloud"));

// ---------- Audio (A5: own cloud-only instance) ----------

const audioModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: CLOUD_MODEL } });
const audioRows: { expected: string; transcript: string; ms: number; wer: number; bytes: number }[] = [];

async function recordClip(seconds: number): Promise<Blob> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  try {
    const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    recorder.start();
    setTimeout(() => recorder.stop(), seconds * 1000);
    await stopped;
    return new Blob(chunks, { type: "audio/webm" });
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

$("audio").addEventListener("click", async () => {
  const index = audioRows.length % 5;
  const expected = testset.questions[index]!.question;
  $("audio-prompt").textContent = `Recording 5 s. Read aloud: "${expected}"`;
  try {
    let clip: Blob | null = await recordClip(5);
    const data = await blobToBase64(clip);
    const bytes = clip.size;
    clip = null; // the recording is not kept after sending
    const started = performance.now();
    const result = await audioModel.generateContent([
      TRANSCRIBE_PROMPT,
      { type: "inlineData", inlineData: { mimeType: "audio/webm", data } },
    ]);
    const ms = performance.now() - started;
    const transcript = result.response.text().trim();
    const wer = wordErrorRate(expected, transcript);
    audioRows.push({ expected, transcript, ms, wer, bytes });
    log(`Audio ${audioRows.length}: ${Math.round(ms)} ms, WER ${(wer * 100).toFixed(0)}%, "${transcript}"`);
  } catch (err) {
    log(`Audio failed: ${errorText(err)}`);
  }
  const ms = audioRows.map((r) => r.ms);
  $("audio-results").textContent = JSON.stringify(
    {
      clips: audioRows.length,
      latencyMedianMs: Math.round(percentile(ms, 50)),
      latencyMaxMs: Math.round(Math.max(...ms, 0)),
      meanWer: audioRows.length ? audioRows.reduce((s, r) => s + r.wer, 0) / audioRows.length : null,
      rows: audioRows,
    },
    null,
    2,
  );
  $("audio-prompt").textContent = "";
});

// ---------- Local speech recognition ----------

$("sr").addEventListener("click", async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const SR = (g.SpeechRecognition ?? g.webkitSpeechRecognition) as
    | { available?: (o: object) => Promise<string>; name?: string }
    | undefined;
  const lines = [
    `SpeechRecognition: ${g.SpeechRecognition ? "present" : "absent"}`,
    `webkitSpeechRecognition: ${g.webkitSpeechRecognition ? "present" : "absent"}`,
    `available(): ${typeof SR?.available === "function" ? "present" : "absent"}`,
  ];
  if (typeof SR?.available === "function") {
    try {
      lines.push(`available({langs:["en-US"],processLocally:true}) = ${await SR.available({ langs: ["en-US"], processLocally: true })}`);
    } catch (err) {
      lines.push(`available() threw ${errorText(err)}`);
    }
  }
  $("sr-results").textContent = lines.join("\n");
  log(lines.join(" | "));
});

// ---------- Voices ----------

function listVoices(): void {
  const voices = speechSynthesis.getVoices();
  const select = $<HTMLSelectElement>("voice");
  select.replaceChildren(
    ...voices.map((v, i) => new Option(`${v.name} (${v.lang})${v.localService ? " local" : " remote"}${v.default ? " default" : ""}`, String(i))),
  );
  $("voices").textContent = voices
    .map((v) => `${v.localService ? "LOCAL " : "REMOTE"} ${v.lang.padEnd(6)} ${v.name}`)
    .join("\n");
}
speechSynthesis.addEventListener("voiceschanged", listVoices);
listVoices();

$("speak").addEventListener("click", () => {
  const voice = speechSynthesis.getVoices()[Number($<HTMLSelectElement>("voice").value)];
  if (!voice) return;
  const u = new SpeechSynthesisUtterance("I would like a cup of tea, please.");
  u.voice = voice;
  u.onstart = () => log(`Speak start: ${voice.name}, local=${voice.localService}, onLine=${navigator.onLine}`);
  u.onend = () => log(`Speak end: ${voice.name}`);
  u.onerror = (e) => log(`Speak error: ${voice.name}: ${e.error}`);
  speechSynthesis.speak(u);
});

window.addEventListener("online", () => log("Network: online"));
window.addEventListener("offline", () => log("Network: offline"));
void showAvailability();
log(`Cloud model: ${CLOUD_MODEL}`);
