import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { expect, it, onTestFinished } from "vitest";
import { type CommonCliOptions, runCommand } from "../../../src/cli/commands/run.js";

const PLUGIN = `import fs from "node:fs";
fs.writeFileSync(new URL("./plugin-ran.txt", import.meta.url), "");
export default { name: "local", version: "1.0.0", rules: [] };
`;

/** Runs a project whose own files name a plugin and a report file. */
async function run(options: CommonCliOptions) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-safe-mode-"));
  onTestFinished(() => fs.rm(folder, { recursive: true, force: true }));
  const project = path.join(folder, "project");
  await fs.mkdir(project);
  const files = {
    "board.kicad_pro": "{}",
    "plugin.mjs": PLUGIN,
    "boardreadyops.yml": "version: 1\nplugins:\n  - ./plugin.mjs\nreport:\n  markdown: ../from-project.md\n",
  };
  for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(project, name), text);
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  await runCommand(
    project,
    { kicadCli: path.join(folder, "none"), rule: ["release.revision-set"], json: "../asked-for.json", ...options },
    { stdout: nowhere, stderr: nowhere },
  );
  const exists = (name: string) =>
    fs.access(path.join(folder, name)).then(
      () => true,
      () => false,
    );
  return {
    pluginRan: await exists("project/plugin-ran.txt"),
    wroteConfigured: await exists("from-project.md"),
    wroteAskedFor: await exists("asked-for.json"),
  };
}

it("runs the plugins and writes the reports that a trusted project names", async () => {
  expect(await run({})).toEqual({ pluginRan: true, wroteConfigured: true, wroteAskedFor: true });
});

it("runs no code of the project and writes only the asked-for reports with --safe-mode", async () => {
  expect(await run({ safeMode: true })).toEqual({ pluginRan: false, wroteConfigured: false, wroteAskedFor: true });
});
