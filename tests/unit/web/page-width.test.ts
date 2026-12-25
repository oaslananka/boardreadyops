import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const roots = ["apps/web/app", "apps/web/components"];

// Single-message screens and pages a recipient opens without the workspace menu stay narrow.
const narrow = [
  "app/deliveries/[token]/page.tsx",
  "app/error.tsx",
  "app/not-found.tsx",
  "app/intake/[slug]/page.tsx",
  "app/runs/[runId]/error.tsx",
  "app/runs/[runId]/not-found.tsx",
  "components/run-unavailable.tsx",
];

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sources(file);
    return file.endsWith(".tsx") ? [file.replaceAll("\\", "/")] : [];
  });
}

describe("workspace page width", () => {
  it("gives every screen with the workspace menu the same frame", () => {
    const different = roots
      .flatMap(sources)
      .filter((file) => !narrow.some((allowed) => file.endsWith(allowed)))
      .flatMap((file) => {
        const source = readFileSync(file, "utf8");
        // Only screens inside the workspace shell; marketing pages own their layout.
        if (!source.includes("<AppShell") && !file.endsWith("app/settings/layout.tsx")) return [];
        const mains = source.match(/<main\b[^<]*?>/gsu) ?? [];
        return mains.some((tag) => !tag.includes("max-w-[1600px]")) ? [file] : [];
      });
    expect(different).toEqual([]);
  });
});
