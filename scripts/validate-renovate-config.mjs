import { spawn } from "node:child_process";

const RENOVATE_VALIDATOR_IMAGE =
  "renovate/renovate:45.49.5@sha256:cd9a8a3b2861a6688f5928a51aa738db8c176af8b16143d30d5c4b35b4b79c20";

const args = [
  "run",
  "--rm",
  "--network=none",
  "--mount",
  `type=bind,src=${process.cwd()},dst=/workspace,readonly`,
  "--workdir",
  "/workspace",
  "--entrypoint",
  "renovate-config-validator",
  RENOVATE_VALIDATOR_IMAGE,
  "renovate.json",
];

const child = spawn("/usr/bin/docker", args, {
  stdio: "inherit",
  windowsHide: true,
});

child.once("error", (error) => {
  process.stderr.write(`Renovate configuration validation failed to start: ${error.message}\n`);
  process.exitCode = 1;
});

child.once("exit", (code, signal) => {
  if (signal) {
    process.stderr.write(`Renovate configuration validation terminated by ${signal}\n`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = code ?? 1;
});
