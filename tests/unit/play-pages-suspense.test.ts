import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "src", "app", "(play)");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return pages(p);
    return name === "page.tsx" ? [p] : [];
  });
}

describe("(play) pages", () => {
  it("every (play) page renders its data inside Suspense", () => {
    const files = pages(ROOT);
    expect(files.length).toBeGreaterThan(0);
    const missing = files.filter(
      (f) => !readFileSync(f, "utf8").includes("<Suspense"),
    );
    expect(missing).toEqual([]);
  });
});
