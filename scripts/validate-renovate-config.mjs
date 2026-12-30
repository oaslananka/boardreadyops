import { spawn } from "node:child_process";

const RENOVATE_VALIDATOR_IMAGE =
  "renovate/renovate:44.264.1@sha256:35777dd4aa87beee05ba64c7728a2c5e3c70687fdb654909710bac93c697efd1";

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
