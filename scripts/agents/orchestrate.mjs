#!/usr/bin/env node
// Multi-agent build orchestrator.
//
// Runs the tickets in scripts/agents/tickets.json with Codex and Claude Code in parallel.
// Each ticket gets its own git worktree and branch. When the agent finishes and all checks
// pass, the orchestrator commits with the configured identity and merges into the base
// branch, then starts every ticket whose dependencies are now done.
//
// Usage: node scripts/agents/orchestrate.mjs <command> [options]
//   init                     git init (if needed) and commit the current files
//   run [options]            schedule and run ready tickets until nothing is left
//     --codex N              parallel Codex agents (default 3)
//     --claude N             parallel Claude agents (default 2)
//     --phase build|test|all which tickets to run (default build)
//     --only T03,T04         run only these tickets (dependencies must be done)
//     --no-stretch           skip stretch tickets
//     --push                 push the base branch after each merge (checks gh login first)
//     --dry-run              print the plan and commands without running anything
//   status                   show every ticket's state
//   approve <ID>             mark a needs-human ticket as done
//   skip <ID>                mark a ticket as skipped (counts as done for dependencies)
//   retry <ID>               put a failed or needs-human ticket back to pending
//   resume                   clear a halt caused by failing checks on the base branch
//   clean                    remove worktrees of done and skipped tickets
//
// Environment:
//   AGENT_GIT_NAME, AGENT_GIT_EMAIL   commit identity (required for init and run)
//   AGENT_GITHUB_LOGIN                required with --push; must match `gh api user`
//   CODEX_BIN, CLAUDE_BIN             agent binaries (auto-detected)
//   CODEX_MODEL, CLAUDE_MODEL         optional model overrides
//   CLAUDE_MAX_BUDGET_USD             optional per-run budget cap for Claude
//   AGENT_TIMEOUT_MIN                 per agent run timeout (default 90)
//   AGENT_BASE_BRANCH                 base branch (default main)
//   AGENT_WORKTREES                   worktree folder (default ../<repo>-worktrees)

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { prepareTicketWorktree, WorktreeNeedsReview } from "./worktree.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TICKETS = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/agents/tickets.json"), "utf8"));
const BY_ID = new Map(TICKETS.map((t) => [t.id, t]));
const AGENTS_DIR = path.join(REPO, ".agents");
const LOG_DIR = path.join(AGENTS_DIR, "logs");
const STATE_FILE = path.join(AGENTS_DIR, "state.json");
const WT_ROOT = process.env.AGENT_WORKTREES || path.resolve(REPO, "..", `${path.basename(REPO)}-worktrees`);
const BASE = process.env.AGENT_BASE_BRANCH || "main";
const TIMEOUT_MS = Number(process.env.AGENT_TIMEOUT_MIN || 90) * 60_000;
const CHECK_SCRIPTS = ["typecheck", "lint", "test", "build"];
const DONE_STATES = new Set(["done", "skipped"]);

const CLAUDE_TOOLS = [
  "Read", "Edit", "Write", "Glob", "Grep", "WebFetch", "WebSearch",
  "Bash(npm *)", "Bash(npx *)", "Bash(node *)",
  "Bash(git status *)", "Bash(git diff *)", "Bash(git log *)", "Bash(git show *)",
  "Bash(ls *)", "Bash(mkdir *)",
];

// ---------- small helpers ----------

class NeedsHuman extends Error {}

function log(msg) {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`[${ts}] ${msg}`);
}

function findBin(envName, name, fallbacks = []) {
  if (process.env[envName]) return process.env[envName];
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) return p;
  }
  return fallbacks.find((p) => fs.existsSync(p)) || null;
}

const CODEX_BIN = findBin("CODEX_BIN", "codex", ["/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex"]);
const CLAUDE_BIN = findBin("CLAUDE_BIN", "claude", [path.join(os.homedir(), ".local/bin/claude")]);

function identityEnv() {
  const name = process.env.AGENT_GIT_NAME;
  const email = process.env.AGENT_GIT_EMAIL;
  if (!name || !email) {
    console.error("Set AGENT_GIT_NAME and AGENT_GIT_EMAIL (commit identity) before running.");
    process.exit(2);
  }
  return { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };
}

/** Run a command, append output to logFile, keep a tail in memory. */
function exec(cmd, args, { cwd = REPO, env = {}, logFile, timeoutMs = 0, input } = {}) {
  return new Promise((resolve) => {
    const out = logFile ? fs.createWriteStream(logFile, { flags: "a" }) : null;
    out?.write(`\n$ ${[cmd, ...args].map((a) => (a.length > 200 ? a.slice(0, 200) + "…" : a)).join(" ")}\n  (cwd ${cwd})\n`);
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
    let tail = "";
    const onData = (d) => {
      out?.write(d);
      tail = (tail + d.toString()).slice(-60_000);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    let timer = null;
    let timedOut = false;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGINT");
        setTimeout(() => child.kill("SIGTERM"), 15_000);
      }, timeoutMs);
    }
    child.on("error", (err) => onData(`\n[spawn error] ${err.message}\n`));
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      out?.write(`\n[exit ${code}${timedOut ? ", timed out" : ""}]\n`);
      out?.end();
      resolve({ code: code ?? 1, tail, timedOut });
    });
    if (input !== undefined) child.stdin.write(input);
    child.stdin.end();
  });
}

async function git(args, opts = {}) {
  const res = await exec("git", args, { ...opts, env: { ...identityEnvSafe(), ...(opts.env || {}) } });
  if (opts.strict !== false && res.code !== 0) throw new Error(`git ${args.join(" ")} failed:\n${res.tail.slice(-2000)}`);
  return res;
}

function identityEnvSafe() {
  const name = process.env.AGENT_GIT_NAME;
  const email = process.env.AGENT_GIT_EMAIL;
  return name && email
    ? { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email }
    : {};
}

// Serialise every git operation that touches the shared repository.
let repoChain = Promise.resolve();
function withRepoLock(fn) {
  const p = repoChain.then(fn, fn);
  repoChain = p.catch(() => {});
  return p;
}

// ---------- state ----------

function loadState() {
  let s = { tickets: {}, halted: null };
  if (fs.existsSync(STATE_FILE)) s = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  for (const t of TICKETS) s.tickets[t.id] ??= { state: "pending", attempts: 0, note: "" };
  return s;
}

let state = loadState();

function saveState() {
  fs.mkdirSync(AGENTS_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

function setState(id, value, note = "") {
  const entry = state.tickets[id];
  entry.state = value;
  entry.note = note;
  entry.updatedAt = new Date().toISOString();
  saveState();
  log(`${id} → ${value}${note ? ` (${note.split("\n")[0].slice(0, 160)})` : ""}`);
}

const isDone = (id) => DONE_STATES.has(state.tickets[id]?.state);

// ---------- prompts ----------

function implementPrompt(t, continuing) {
  return `You are a coding agent implementing one ticket in this repository. An orchestrator runs you unattended; nobody can answer questions.

Ticket: ${t.id} — ${t.title}
Ticket file: docs/tickets/${t.file}
${continuing ? "\nThis ticket already has a worktree or branch. Inspect the current changes, commits and report first. Preserve prior work and continue the remaining acceptance checks.\n" : ""}

1. Read AGENTS.md, docs/SPEC.md (the amendments at the top override the original sections) and the ticket file.
2. Implement everything the ticket asks, staying inside its Scope.
3. If package.json exists, run npm run typecheck, npm run lint, npm run test and npm run build, and fix every failure.
4. Do NOT run git commit, git push, git merge, git rebase or git checkout, and do not open pull requests. The orchestrator commits and merges your work.
5. If something is ambiguous, choose the option most consistent with the spec and record the decision.
6. Write docs/reports/${t.id}.md containing: a summary of changes; every acceptance criterion marked done, not done, or needs manual check (with the reason); decisions you made; anything you could not verify (for example on-device AI, offline behaviour, real camera or microphone); suggested follow-ups.`;
}

function fixPrompt(t, failed, tail) {
  return `You are continuing ticket ${t.id} — ${t.title} (docs/tickets/${t.file}). An orchestrator runs you unattended.

These checks failed after your changes: ${failed.join(", ")}.
Fix the failures without widening the ticket's scope. Do not commit. Then update docs/reports/${t.id}.md.

Last part of the check output:
\`\`\`
${tail.slice(-12_000)}
\`\`\``;
}

function conflictPrompt(t, files) {
  return `You are continuing ticket ${t.id} — ${t.title} (docs/tickets/${t.file}). An orchestrator runs you unattended.

Merging the latest ${BASE} branch into this ticket's branch produced conflicts in:
${files.map((f) => `- ${f}`).join("\n")}

Resolve every conflict so that both the changes already on ${BASE} and this ticket's intent are kept. Remove all conflict markers. If package.json exists, run npm run typecheck, npm run lint, npm run test and npm run build and fix failures. Do not commit, merge, rebase or abort the merge; the orchestrator finishes it.`;
}

// ---------- agents ----------

let npmCacheDir = null;
async function npmCache() {
  if (npmCacheDir) return npmCacheDir;
  const r = await exec("npm", ["config", "get", "cache"]);
  npmCacheDir = r.code === 0 ? r.tail.trim().split("\n").pop() : path.join(os.homedir(), ".npm");
  return npmCacheDir;
}

async function agentCommand(t, wt, prompt, label) {
  const lastMsg = path.join(LOG_DIR, `${t.id}.${label}.last.md`);
  if (t.owner === "codex") {
    if (!CODEX_BIN) throw new Error("Codex CLI not found. Set CODEX_BIN.");
    const firebaseCache = path.join(os.homedir(), ".cache", "firebase");
    fs.mkdirSync(firebaseCache, { recursive: true });
    const args = [
      "-a", "never",
      "exec",
      "-s", "workspace-write",
      "-C", wt,
      "-c", "sandbox_workspace_write.network_access=true",
      "--add-dir", await npmCache(),
      "--add-dir", firebaseCache,
      "--json",
      "-o", lastMsg,
    ];
    if (process.env.CODEX_MODEL) args.push("-m", process.env.CODEX_MODEL);
    args.push("-");
    return { cmd: CODEX_BIN, args, input: prompt };
  }
  if (!CLAUDE_BIN) throw new Error("Claude Code CLI not found. Set CLAUDE_BIN.");
  const args = [
    "-p", prompt,
    "--permission-mode", "acceptEdits",
    "--permission-prompts", "none",
    "--output-format", "json",
  ];
  if (process.env.CLAUDE_MODEL) args.push("--model", process.env.CLAUDE_MODEL);
  if (process.env.CLAUDE_MAX_BUDGET_USD) args.push("--max-budget-usd", process.env.CLAUDE_MAX_BUDGET_USD);
  args.push("--allowedTools", ...CLAUDE_TOOLS);
  return { cmd: CLAUDE_BIN, args, input: undefined };
}

async function runAgent(t, wt, prompt, label) {
  const logFile = path.join(LOG_DIR, `${t.id}.log`);
  fs.appendFileSync(logFile, `\n===== ${t.owner} ${label} ${new Date().toISOString()} =====\n${prompt}\n`);
  const { cmd, args, input } = await agentCommand(t, wt, prompt, label);
  const res = await exec(cmd, args, { cwd: wt, logFile, timeoutMs: TIMEOUT_MS, input, env: { CI: "1" } });
  if (t.owner === "claude") {
    const m = res.tail.match(/"total_cost_usd"\s*:\s*([0-9.]+)/);
    if (m) state.tickets[t.id].costUsd = (state.tickets[t.id].costUsd || 0) + Number(m[1]);
  }
  return res;
}

// ---------- checks ----------

function readPkg(dir) {
  const p = path.join(dir, "package.json");
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
}

async function installDeps(dir, logFile) {
  if (!readPkg(dir)) return;
  const hasLock = fs.existsSync(path.join(dir, "package-lock.json"));
  const res = await exec("npm", [hasLock ? "ci" : "install"], { cwd: dir, logFile, env: { CI: "1" } });
  if (res.code !== 0) throw new Error(`npm ${hasLock ? "ci" : "install"} failed`);
}

async function runChecks(dir, logFile) {
  const pkg = readPkg(dir);
  if (!pkg) return { ok: true, failed: [], tail: "" };
  const failed = [];
  let tail = "";
  for (const s of CHECK_SCRIPTS) {
    if (!pkg.scripts?.[s]) continue;
    const res = await exec("npm", ["run", s], { cwd: dir, logFile, env: { CI: "1" }, timeoutMs: 20 * 60_000 });
    if (res.code !== 0) {
      failed.push(s);
      tail += `\n--- npm run ${s} ---\n${res.tail.slice(-6000)}`;
    }
  }
  return { ok: failed.length === 0, failed, tail };
}

// ---------- git flow ----------

const branchOf = (t) => t.file.replace(/\.md$/, "").toLowerCase();

async function changedFiles(dir) {
  const r = await git(["status", "--porcelain"], { cwd: dir });
  return r.tail.split("\n").filter(Boolean).map((l) => l.slice(3));
}

function scopeWarnings(t, files) {
  const w = [];
  if (t.id !== "T01" && files.some((f) => f.startsWith("src/contracts/"))) w.push("touched src/contracts");
  if (!fs.existsSync(path.join(WT_ROOT, t.id, "docs/reports", `${t.id}.md`))) w.push("no report written");
  return w;
}

async function commitAll(t, dir, message) {
  identityEnv();
  await git(["add", "-A"], { cwd: dir });
  const staged = await git(["diff", "--cached", "--name-only"], { cwd: dir });
  if (!staged.tail.trim()) return false;
  await git(["commit", "-m", message || `${t.id}: ${t.title}`, "-m", `Ticket: docs/tickets/${t.file}`], { cwd: dir });
  const who = await git(["log", "-1", "--format=%an <%ae>|%cn <%ce>"], { cwd: dir });
  const want = `${process.env.AGENT_GIT_NAME} <${process.env.AGENT_GIT_EMAIL}>`;
  if (who.tail.trim() !== `${want}|${want}`) throw new Error(`commit identity mismatch: ${who.tail.trim()}`);
  return true;
}

async function baseIsClean() {
  const head = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (head.tail.trim() !== BASE) throw new NeedsHuman(`repository folder is on ${head.tail.trim()}, expected ${BASE}`);
  const st = await git(["status", "--porcelain"]);
  if (st.tail.trim()) throw new NeedsHuman(`repository folder has uncommitted changes:\n${st.tail.trim().slice(0, 500)}`);
}

async function mergeIntoBase(t, wt, opts) {
  const logFile = path.join(LOG_DIR, `${t.id}.log`);
  if (state.halted) throw new NeedsHuman(`not merged because the run is halted: ${state.halted}`);
  await baseIsClean();
  const lockBefore = hashFile(path.join(REPO, "package-lock.json"));
  let merge = await git(["merge", "--no-ff", "--no-edit", branchOf(t)], { strict: false, logFile });
  if (merge.code !== 0) {
    await git(["merge", "--abort"], { strict: false });
    log(`${t.id}: merge conflict, merging ${BASE} into the ticket branch`);
    const inner = await git(["merge", "--no-edit", BASE], { cwd: wt, strict: false, logFile });
    if (inner.code !== 0) {
      const u = await git(["diff", "--name-only", "--diff-filter=U"], { cwd: wt });
      const files = u.tail.split("\n").filter(Boolean);
      await installDeps(wt, logFile).catch(() => {});
      await runAgent(t, wt, conflictPrompt(t, files), "conflict");
      const markers = await exec("git", ["grep", "-n", "-E", "^(<<<<<<<|>>>>>>>) ", "--", ...files], { cwd: wt });
      if (markers.code === 0) throw new NeedsHuman(`conflict markers left in ${files.join(", ")}`);
      await git(["add", "-A"], { cwd: wt });
      await git(["commit", "--no-edit"], { cwd: wt });
    }
    await installDeps(wt, logFile);
    const checks = await runChecks(wt, logFile);
    if (!checks.ok) throw new NeedsHuman(`checks failed after merging ${BASE} into branch: ${checks.failed.join(", ")}`);
    merge = await git(["merge", "--no-ff", "--no-edit", branchOf(t)], { strict: false, logFile });
    if (merge.code !== 0) {
      await git(["merge", "--abort"], { strict: false });
      throw new NeedsHuman("merge into base still conflicts");
    }
  }
  // Integration check on the base branch.
  if (readPkg(REPO)) {
    if (lockBefore !== hashFile(path.join(REPO, "package-lock.json")) || !fs.existsSync(path.join(REPO, "node_modules"))) {
      await installDeps(REPO, logFile);
    }
    const checks = await runChecks(REPO, logFile);
    if (!checks.ok) {
      state.halted = `${BASE} checks failed after merging ${t.id}: ${checks.failed.join(", ")}`;
      saveState();
      throw new NeedsHuman(state.halted);
    }
  }
  if (opts.push) await pushBase();
}

function hashFile(p) {
  return fs.existsSync(p) ? crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") : null;
}

async function pushBase() {
  const want = process.env.AGENT_GITHUB_LOGIN;
  if (!want) throw new NeedsHuman("--push needs AGENT_GITHUB_LOGIN");
  const who = await exec("gh", ["api", "user", "--jq", ".login"]);
  if (who.code !== 0 || who.tail.trim() !== want) {
    throw new NeedsHuman(`GitHub login is "${who.tail.trim()}", expected "${want}"; not pushing`);
  }
  await git(["push", "origin", BASE]);
}

// ---------- ticket pipeline ----------

async function processTicket(t, opts) {
  const wt = path.join(WT_ROOT, t.id);
  const logFile = path.join(LOG_DIR, `${t.id}.log`);
  state.tickets[t.id].attempts += 1;

  setState(t.id, "running", "preparing worktree");
  const continuing = await withRepoLock(() =>
    prepareTicketWorktree({ worktree: wt, branch: branchOf(t), base: BASE, git }),
  );
  await installDeps(wt, logFile);

  setState(t.id, "running", `${t.owner} implementing`);
  const first = await runAgent(t, wt, implementPrompt(t, continuing), "implement");
  if (first.code !== 0) log(`${t.id}: agent exited ${first.code}${first.timedOut ? " (timed out)" : ""}; checking its work anyway`);

  setState(t.id, "running", "checks");
  let checks = await runChecks(wt, logFile);
  if (!checks.ok) {
    setState(t.id, "running", `fixing ${checks.failed.join(", ")}`);
    await runAgent(t, wt, fixPrompt(t, checks.failed, checks.tail), "fix");
    checks = await runChecks(wt, logFile);
    if (!checks.ok) throw new Error(`checks still failing: ${checks.failed.join(", ")}`);
  }

  const files = await changedFiles(wt);
  const committed = await git(["diff", "--name-only", `${BASE}...HEAD`], { cwd: wt });
  if (files.length === 0 && !committed.tail.trim()) throw new Error("agent made no changes");
  const warnings = scopeWarnings(t, [...files, ...committed.tail.split("\n").filter(Boolean)]);
  await commitAll(t, wt);

  setState(t.id, "running", "merging");
  await withRepoLock(() => mergeIntoBase(t, wt, opts));

  if (t.human) setState(t.id, "needs-human", t.humanNote);
  else setState(t.id, "done", warnings.join("; "));
}

// ---------- scheduler ----------

function selected(t, opts) {
  if (opts.only && !opts.only.includes(t.id)) return false;
  if (opts.phase !== "all" && t.phase !== opts.phase) return false;
  if (opts.noStretch && t.stretch) return false;
  return true;
}

async function runAll(opts) {
  identityEnv();
  if (state.halted) {
    console.error(`Halted: ${state.halted}\nFix the base branch, then run: node scripts/agents/orchestrate.mjs resume`);
    process.exit(1);
  }
  fs.mkdirSync(LOG_DIR, { recursive: true });
  // Reset tickets left mid-flight by an interrupted run.
  for (const [id, e] of Object.entries(state.tickets)) if (e.state === "running") setState(id, "pending", "reset after interrupted run");

  const limits = { codex: opts.codex, claude: opts.claude };
  const active = new Map();
  for (;;) {
    // When halted, start nothing new but let running tickets finish.
    const ready = state.halted
      ? []
      : TICKETS.filter((t) => selected(t, opts) && state.tickets[t.id].state === "pending" && t.deps.every(isDone));
    for (const t of ready) {
      const running = [...active.keys()].filter((id) => BY_ID.get(id).owner === t.owner).length;
      if (running >= limits[t.owner]) continue;
      state.tickets[t.id].state = "running";
      const p = processTicket(t, opts)
        .catch((err) => {
          if (err instanceof NeedsHuman || err instanceof WorktreeNeedsReview) setState(t.id, "needs-human", err.message);
          else setState(t.id, "failed", err.message);
        })
        .finally(() => active.delete(t.id));
      active.set(t.id, p);
    }
    if (active.size === 0) break;
    await Promise.race(active.values());
  }
  printStatus();
  if (state.halted) console.log(`\nHalted: ${state.halted}`);
}

// ---------- commands ----------

function printStatus() {
  const rows = TICKETS.map((t) => {
    const e = state.tickets[t.id];
    const waiting = t.deps.filter((d) => !isDone(d));
    const cost = e.costUsd ? ` $${e.costUsd.toFixed(2)}` : "";
    const extra = e.state === "pending" && waiting.length ? `waiting on ${waiting.join(", ")}` : e.note || "";
    return `${t.id}  ${t.owner.padEnd(6)} ${t.phase.padEnd(5)} ${e.state.padEnd(11)} ${t.title.slice(0, 44).padEnd(44)}${cost}  ${extra.split("\n")[0].slice(0, 90)}`;
  });
  console.log(rows.join("\n"));
}

function planWaves(opts) {
  const chosen = TICKETS.filter((t) => selected(t, opts) && !isDone(t.id));
  const level = new Map();
  const depth = (t) => {
    if (level.has(t.id)) return level.get(t.id);
    const d = Math.max(0, ...t.deps.filter((x) => !isDone(x)).map((x) => depth(BY_ID.get(x)) + 1));
    level.set(t.id, d);
    return d;
  };
  chosen.forEach(depth);
  const waves = [];
  for (const t of chosen) (waves[level.get(t.id)] ??= []).push(t);
  return waves.filter(Boolean);
}

async function dryRun(opts) {
  console.log(`Repository: ${REPO}\nWorktrees:  ${WT_ROOT}\nBase:       ${BASE}\nCodex:      ${CODEX_BIN || "NOT FOUND"}\nClaude:     ${CLAUDE_BIN || "NOT FOUND"}`);
  console.log(`Parallel:   codex ${opts.codex}, claude ${opts.claude}\n`);
  planWaves(opts).forEach((w, i) => {
    console.log(`Wave ${i + 1}: ${w.map((t) => `${t.id}(${t.owner}${t.human ? ", human gate" : ""})`).join("  ")}`);
  });
  for (const owner of ["codex", "claude"]) {
    const t = TICKETS.find((x) => x.owner === owner);
    const { cmd, args } = await agentCommand(t, path.join(WT_ROOT, t.id), "<prompt>", "implement");
    console.log(`\n${owner} command for ${t.id}:\n  cd ${path.join(WT_ROOT, t.id)}\n  ${cmd} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(" ")}`);
  }
}

async function init() {
  const env = identityEnv();
  if (!fs.existsSync(path.join(REPO, ".git"))) await git(["init", "-b", BASE]);
  const gi = path.join(REPO, ".gitignore");
  const current = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : "";
  const need = [".agents/", "node_modules/", ".env", ".env.*", "!.env.example"].filter((l) => !current.split("\n").includes(l));
  if (need.length) fs.appendFileSync(gi, (current && !current.endsWith("\n") ? "\n" : "") + need.join("\n") + "\n");
  await git(["add", "-A"], { env });
  const staged = await git(["diff", "--cached", "--name-only"]);
  if (staged.tail.trim()) {
    await git(["commit", "-m", "Add product specification, build tickets and agent orchestrator"], { env });
    log("Initial commit created.");
  } else log("Nothing to commit.");
}

function parseArgs(argv) {
  const opts = { codex: 3, claude: 2, phase: "build", only: null, noStretch: false, push: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--codex") opts.codex = Number(argv[++i]);
    else if (a === "--claude") opts.claude = Number(argv[++i]);
    else if (a === "--phase") opts.phase = argv[++i];
    else if (a === "--only") opts.only = argv[++i].split(",").map((s) => s.trim().toUpperCase());
    else if (a === "--no-stretch") opts.noStretch = true;
    else if (a === "--push") opts.push = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else opts._ = [...(opts._ || []), a];
  }
  if (!["build", "test", "all"].includes(opts.phase)) throw new Error("--phase must be build, test or all");
  return opts;
}

function requireTicket(id) {
  const t = BY_ID.get((id || "").toUpperCase());
  if (!t) {
    console.error(`Unknown ticket: ${id}`);
    process.exit(2);
  }
  return t;
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const opts = parseArgs(rest);
  switch (command) {
    case "init":
      return init();
    case "run":
      return opts.dryRun ? dryRun(opts) : runAll(opts);
    case "status":
      return printStatus();
    case "approve": {
      const t = requireTicket(opts._?.[0]);
      if (state.tickets[t.id].state !== "needs-human") console.warn(`${t.id} is ${state.tickets[t.id].state}, approving anyway`);
      return setState(t.id, "done", "approved by you");
    }
    case "skip": {
      const t = requireTicket(opts._?.[0]);
      return setState(t.id, "skipped", "skipped by you");
    }
    case "retry": {
      const t = requireTicket(opts._?.[0]);
      return setState(t.id, "pending", "retry requested");
    }
    case "resume":
      state.halted = null;
      saveState();
      return log("Halt cleared.");
    case "clean": {
      for (const t of TICKETS) {
        const wt = path.join(WT_ROOT, t.id);
        if (isDone(t.id) && fs.existsSync(wt)) {
          const removed = await git(["worktree", "remove", wt], { strict: false });
          log(removed.code === 0 ? `removed worktree ${t.id}` : `kept worktree ${t.id}: ${removed.tail.trim()}`);
        }
      }
      return git(["worktree", "prune"]);
    }
    default:
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).slice(0, 36).map((l) => l.slice(3)).join("\n"));
  }
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exit(1);
});
