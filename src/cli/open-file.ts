import { spawn } from "node:child_process";
import path from "node:path";

interface OpenCommand {
  command: string;
  args: string[];
}

const SWITCHED_OFF = new Set(["", "0", "false"]);

function isSet(value: string | undefined): boolean {
  return value !== undefined && !SWITCHED_OFF.has(value.trim().toLowerCase());
}

/** False on build servers, in remote shells and on Linux without a desktop. */
export function browserAvailable(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): boolean {
  if ([env.CI, env.GITHUB_ACTIONS, env.SSH_CONNECTION, env.SSH_TTY].some(isSet)) return false;
  return platform === "win32" || platform === "darwin" || isSet(env.DISPLAY) || isSet(env.WAYLAND_DISPLAY);
}

/** The program that opens a file with what the user has chosen for it. The name of the file never reaches a shell. */
export function openCommand(
  file: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): OpenCommand {
  if (platform === "win32") {
    const command = path.win32.join(env.SystemRoot ?? String.raw`C:\Windows`, "System32", "rundll32.exe");
    // The plain path: this handler does nothing at all with an encoded file address.
    return { command, args: ["url.dll,FileProtocolHandler", file] };
  }
  return { command: platform === "darwin" ? "/usr/bin/open" : "xdg-open", args: [file] };
}

/** Starts the program and does not wait for it. Returns false when it could not be started. */
export function openFile(file: string, { command, args }: OpenCommand = openCommand(file)): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.once("error", () => {
      resolve(false);
    });
    child.once("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
}
