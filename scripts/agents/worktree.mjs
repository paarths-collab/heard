import fs from "node:fs";
import path from "node:path";

export class WorktreeNeedsReview extends Error {}

export async function prepareTicketWorktree({ worktree, branch, base, git }) {
  fs.mkdirSync(path.dirname(worktree), { recursive: true });
  const ref = `refs/heads/${branch}`;
  if (fs.existsSync(worktree)) {
    const { tail } = await git(["worktree", "list", "--porcelain", "-z"]);
    const realPath = fs.realpathSync(worktree);
    const entry = tail.split("\0\0").map((record) => record.split("\0")).find(
      ([location]) => location === `worktree ${realPath}`,
    );
    if (!entry?.includes(`branch ${ref}`)) {
      throw new WorktreeNeedsReview(`${worktree} is not a worktree on ${branch}. It was left intact.`);
    }

    const { tail: gitDir } = await git(["rev-parse", "--absolute-git-dir"], { cwd: worktree });
    const operations = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "sequencer"];
    if (operations.some((name) => fs.existsSync(path.join(gitDir.trimEnd(), name)))) {
      throw new WorktreeNeedsReview(`Finish or abort the Git operation in ${worktree} before retrying ${branch}.`);
    }
    return true;
  }

  const { code } = await git(["show-ref", "--verify", "--quiet", ref], { strict: false });
  if (code === 0) {
    await git(["worktree", "add", worktree, branch]);
    return true;
  }
  await git(["worktree", "add", "-b", branch, worktree, base]);
  return false;
}
