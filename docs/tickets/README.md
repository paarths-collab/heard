# Ticket board

Spec: [`docs/SPEC.md`](../SPEC.md) (v1.3 amendments at the top). Agent rules: [`AGENTS.md`](../../AGENTS.md). Machine-readable board: [`scripts/agents/tickets.json`](../../scripts/agents/tickets.json).

We build continuously with several agents in parallel. No fixed day plan: a ticket starts as soon as its dependencies are merged.

## Milestones

| Milestone | Rule |
|---|---|
| **Build freeze** | Every Build-phase ticket merged **5 days before the submission deadline**. After this, no new features. |
| **Test phase** | The last 5 days: T23 acceptance pass, bug fixes, T24 demo script and Devpost text, video recording, submission. |

Cut order if the build freeze is at risk: T20, then T19, then the A14 fast path in T14, then charts in T18.

## Owners

- **Codex** (17 tickets): well-specified building blocks, UI screens, storage, rules, tooling.
- **Claude** (8 tickets): contracts, research spikes, AI integration, audio pipeline, head-tracking design, reviews, demo writing.
- **You**: Firebase console setup, running spikes and acceptance tests in your own Chrome, approving human gates, fixing anything the orchestrator hands back, deploying, recording the video.

## Board

Current feature verification follows [T32 — Requested feature verification and repairs](T32-feature-verification.md).

Current user-directed follow-up: [T30 — App Check and a real laptop conversation](T30-live-conversation.md), following [T29 — Patient-controlled personal adaptation](T29-personal-adaptation.md). T28's physical-device and production-cloud acceptance checks remain outstanding; newer tickets do not mark them passed automatically.

| ID | Ticket | Owner | Depends on | Phase |
|---|---|---|---|---|
| [T00](T00-scaffold.md) | Repository scaffold | Codex | none | Build |
| [T01](T01-contracts.md) | Shared contracts and fakes | Claude | T00 | Build |
| [T02](T02-spikes.md) | Spikes and evaluation test set (human gate) | Claude + you | T00 | Build |
| [T03](T03-selection-input.md) | Selection controller, pointer dwell, switch scanning | Codex | T01 | Build |
| [T04](T04-local-storage.md) | Local storage (IndexedDB) | Codex | T01 | Build |
| [T05](T05-speech-output.md) | Speech output | Codex | T01 | Build |
| [T06](T06-firebase-core.md) | Firebase init, Auth, App Check, Firestore, phrases | Codex | T01 | Build |
| [T07](T07-prediction-engines.md) | Local prediction engines | Codex | T01 | Build |
| [T08](T08-home-phrases.md) | App shell, Home, Phrase Library | Codex | T03, T05 | Build |
| [T09](T09-rules-pairing.md) | Security rules and caregiver pairing | Codex | T06 | Build |
| [T10](T10-ai-service.md) | AI service: hybrid inference, modes, consent | Claude | T01, T02, T06, T07 | Build |
| [T11](T11-keyboard.md) | Accessible keyboard | Codex | T03, T07 | Build |
| [T12](T12-caregiver-dashboard.md) | Caregiver dashboard | Codex | T09 | Build |
| [T13](T13-home-replies.md) | AI replies on Home, cloud banner, badges | Codex | T08, T10 | Build |
| [T14](T14-listening.md) | Listening and transcription | Claude | T10 | Build |
| [T15](T15-abbreviation.md) | Abbreviation expansion in keyboard | Codex | T10, T11 | Build |
| [T16](T16-setup-settings.md) | Setup wizard and Settings | Codex | T05, T06, T09, T10 | Build |
| [T17](T17-offline-pwa.md) | Service worker and offline | Codex | T08 | Build |
| [T18](T18-evaluation.md) | Evaluation runner and AI Dashboard | Codex | T02, T10 | Build |
| [T19](T19-head-control.md) | Head control (MediaPipe) | Claude | T03 | Build |
| [T20](T20-webgazer.md) | Webcam gaze (WebGazer), stretch | Codex | T03 | Build |
| [T21](T21-privacy-review.md) | Security and privacy review | Claude | T09, T10, T14 | Build |
| [T22](T22-deploy-docs.md) | Deploy, README, notices | Codex | T17 | Build |
| [T23](T23-acceptance.md) | Acceptance pass, tests A–N (human gate) | Claude + you | T12, T13, T15, T16, T18, T19, T21, T22 | Test |
| [T24](T24-demo-devpost.md) | Demo script and Devpost write-up | Claude | T23 | Test |

## Parallel waves (from dependencies)

| Wave | Tickets that can run together |
|---|---|
| 1 | T00 |
| 2 | T01, T02 |
| 3 | T03, T04, T05, T06, T07 |
| 4 | T08, T09, T11, T19, T20, and T10 once T02 is approved |
| 5 | T12, T13, T14, T15, T16, T17, T18 |
| 6 | T21, T22 |
| Test | T23, then T24 |

## Running the multi-agent build

The orchestrator `scripts/agents/orchestrate.mjs` runs Codex (`codex exec`) and Claude Code (`claude -p`) in parallel. For each ticket it:

1. Creates a git worktree and branch in `../buildhackathon-worktrees/TNN`.
2. Installs dependencies, then runs the ticket's agent unattended.
3. Runs `typecheck`, `lint`, `test`, `build`. On failure, gives the agent one fix attempt.
4. Commits with your configured identity and merges into `main`. On a merge conflict, merges `main` into the branch and lets the agent resolve it.
5. Runs the checks again on `main`. If they fail, it **halts** new work until you fix `main` and run `resume`.
6. Starts every ticket whose dependencies are now done.

Human gates (T02, T23) stop after merging and wait for `approve`. Failures and conflicts it cannot solve are marked `failed` or `needs-human`, with logs in `.agents/logs/TNN.log` and the agent's report in `docs/reports/TNN.md`.

### One-time setup

```bash
export AGENT_GIT_NAME="your-git-name" AGENT_GIT_EMAIL="your-git-email"
```

```bash
node scripts/agents/orchestrate.mjs init
```

```bash
node scripts/agents/orchestrate.mjs run --dry-run
```

### Build

```bash
node scripts/agents/orchestrate.mjs run --codex 3 --claude 2
```

Keep it running in its own terminal. Rerun the same command any time; it picks up where it stopped.

### Day-to-day commands

```bash
node scripts/agents/orchestrate.mjs status
```

```bash
node scripts/agents/orchestrate.mjs approve T02
```

```bash
node scripts/agents/orchestrate.mjs retry T09
```

```bash
node scripts/agents/orchestrate.mjs skip T20
```

```bash
node scripts/agents/orchestrate.mjs resume
```

### Test phase

```bash
node scripts/agents/orchestrate.mjs run --phase test
```

### Rules while it runs

- Do not leave uncommitted changes in the main repository folder; merges wait for a clean `main`.
- Commit your own fixes to `main`, then `retry` or `resume`.
- `--push` pushes `main` after each merge, only when `AGENT_GITHUB_LOGIN` matches the logged-in `gh` account.
- Firestore emulator tests use fixed ports; T06 and T09 run one after the other, so they do not collide.

## Running a single ticket by hand

```text
Implement docs/tickets/T05-speech-output.md. Follow AGENTS.md and docs/SPEC.md.
```
