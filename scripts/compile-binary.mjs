// Run by Bun, not by Node. `bun build --compile` takes no plugins, so the binaries are compiled
// through the API, which can load the board report page module like scripts/build.mjs does.
import { reportPageEsbuildPlugin } from "./report-page-assets.mjs";

const [entrypoint, target, outfile] = process.argv.slice(2);

const result = await globalThis.Bun.build({
  entrypoints: [entrypoint],
  compile: { target, outfile },
  plugins: [reportPageEsbuildPlugin()],
});

if (!result.success) {
  for (const log of result.logs) {
    process.stderr.write(`${log}\n`);
  }
  process.exit(1);
}
