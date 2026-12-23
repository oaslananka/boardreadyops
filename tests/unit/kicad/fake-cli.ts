import fs from "node:fs/promises";
import path from "node:path";

export async function writeExecutable(root: string, basename: string, bodyLines: string[]): Promise<string> {
  const js = path.join(root, `${basename}.mjs`);
  const script = path.join(root, process.platform === "win32" ? `${basename}.cmd` : basename);
  await fs.writeFile(js, `const args = process.argv.slice(2);\n${bodyLines.join("\n")}\n`, "utf8");
  if (process.platform === "win32") {
    await fs.writeFile(script, `@echo off\r\n"${process.execPath}" "${js}" %*\r\n`, "utf8");
  } else {
    await fs.writeFile(script, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`, "utf8");
    await fs.chmod(script, 0o755);
  }
  return script;
}
