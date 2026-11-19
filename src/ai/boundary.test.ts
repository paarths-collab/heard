// Source-level boundary check standing in for an ESLint rule (eslint.config.js
// is outside the T10 scope): only src/ai/ may import Firebase AI Logic.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const ROOT = join(SRC, "..");
const AI_IMPORT = /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)["'](?:firebase\/ai|@firebase\/ai)(?:\/[^"']*)?["']/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(?:[cm]?[jt]sx?)$/.test(entry.name) ? [path] : [];
  });
}

describe("Firebase AI boundary", () => {
  it("detects the import forms it guards against", () => {
    expect(AI_IMPORT.test('import { getAI } from "firebase/ai";')).toBe(true);
    expect(AI_IMPORT.test("const m = await import('firebase/ai');")).toBe(true);
    expect(AI_IMPORT.test('import "@firebase/ai";')).toBe(true);
    expect(AI_IMPORT.test('import { getAuth } from "firebase/auth";')).toBe(false);
  });

  it("has no Firebase AI import outside src/ai/", () => {
    // The dev-only T02 spike page under spikes/ is excluded like in ESLint.
    const offenders = [...sourceFiles(SRC), ...sourceFiles(join(ROOT, "tests"))]
      .filter((file) => !relative(SRC, file).startsWith(`ai${sep}`))
      .filter((file) => AI_IMPORT.test(readFileSync(file, "utf8")))
      .map((file) => relative(ROOT, file));
    expect(offenders).toEqual([]);
  });
});
