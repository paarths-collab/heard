// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("precaches the encoded URL that Next requests for a catch-all route chunk", async () => {
  const root = await mkdtemp(join(tmpdir(), "heard-offline-build-"));
  try {
    const out = join(root, "out");
    const chunk = "_next/static/chunks/app/[[...slug]]/page-test.js";
    const requested = chunk.replace("[[...slug]]", "%5B%5B...slug%5D%5D");
    await mkdir(dirname(join(out, chunk)), { recursive: true });
    await writeFile(join(out, chunk), "console.log('loaded');");
    await writeFile(join(out, "index.html"), `<script src="/${requested}"></script>`);

    const builder = fileURLToPath(new URL("./build-offline.mjs", import.meta.url));
    execFileSync(process.execPath, [builder], { cwd: root, stdio: "pipe" });

    const worker = await readFile(join(out, "sw.js"), "utf8");
    expect(worker).toContain(requested);
    expect(worker).not.toContain(chunk);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
