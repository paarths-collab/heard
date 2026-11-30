// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { prepareTicketWorktree, WorktreeNeedsReview } from "./worktree.mjs";

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "heard-ticket-"));
  roots.push(root);
  const repo = path.join(root, "repo");
  const worktree = path.join(root, "worktrees", "T32");
  const base = "main";
  const branch = "t32-test";
  mkdirSync(repo);
  const git = (args, { cwd = repo, strict = true, input } = {}) => {
    try {
      return { code: 0, tail: execFileSync("git", args, { cwd, input, encoding: "utf8", stdio: "pipe" }) };
    } catch (error) {
      if (strict) throw error;
      return { code: error.status, tail: error.stderr };
    }
  };
  const importFile = (target, content, parent) => {
    git(["fast-import", "--quiet"], {
      input: [
        `commit refs/heads/${target}`,
        "committer Worktree Fixture <fixture@example.test> 0 +0000",
        "data 4",
        "seed",
        ...(parent ? [`from refs/heads/${parent}^0`] : []),
        "M 100644 inline notes.txt",
        `data ${Buffer.byteLength(content)}`,
        content,
        "",
      ].join("\n") + "\n",
    });
  };

  git(["init", "-b", base]);
  importFile(base, "base");
  return {
    worktree,
    prepare: () => prepareTicketWorktree({ worktree, branch, base, git }),
    git,
    branch,
    importFile,
  };
}

it("reopens the existing worktree with its staged, unstaged and untracked work", async () => {
  const { worktree, prepare, git } = fixture();
  expect(await prepare()).toBe(false);
  const tracked = path.join(worktree, "notes.txt");
  writeFileSync(tracked, "staged");
  git(["add", "notes.txt"], { cwd: worktree });
  writeFileSync(tracked, "unstaged");
  const draft = path.join(worktree, "draft.txt");
  writeFileSync(draft, "unfinished work");

  expect(await prepare()).toBe(true);
  expect(git(["show", ":notes.txt"], { cwd: worktree }).tail).toBe("staged");
  expect(readFileSync(tracked, "utf8")).toBe("unstaged");
  expect(readFileSync(draft, "utf8")).toBe("unfinished work");
});

it("reattaches an existing ticket branch at its unmerged commit", async () => {
  const { worktree, prepare, git, branch, importFile } = fixture();
  importFile(branch, "already committed", "main");
  const tip = git(["rev-parse", branch]).tail;
  expect(await prepare()).toBe(true);
  expect(git(["rev-parse", "HEAD"], { cwd: worktree }).tail).toBe(tip);
  expect(readFileSync(path.join(worktree, "notes.txt"), "utf8")).toBe("already committed");
});

it("leaves an occupied path alone when it does not belong to the ticket", async () => {
  const { worktree, prepare } = fixture();
  mkdirSync(worktree, { recursive: true });
  const draft = path.join(worktree, "draft.txt");
  writeFileSync(draft, "unrelated data");
  await expect(prepare()).rejects.toBeInstanceOf(WorktreeNeedsReview);
  expect(readFileSync(draft, "utf8")).toBe("unrelated data");
});
