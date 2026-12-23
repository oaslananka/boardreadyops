import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "../../..");
const pluginDir = path.join(repoRoot, "packages/kicad-plugin/plugins");

function runPython(code: string, env?: NodeJS.ProcessEnv) {
  return spawnSync("python3", ["-c", code], {
    cwd: repoRoot,
    env: { ...process.env, PYTHONPATH: pluginDir, ...env },
    encoding: "utf8",
  });
}

function pyQuote(value: string): string {
  return JSON.stringify(value);
}

describe("KiCad plugin", () => {
  it("uses boardreadyops from PATH when it is available", () => {
    const code = `
import json
from boardreadyops_backend import find_boardreadyops
which = lambda name, path=None: "/usr/bin/boardreadyops" if name == "boardreadyops" else None
print(json.dumps(find_boardreadyops({"PATH": "/usr/bin"}, which=which)))
`;
    const result = runPython(code);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout.trim())).toEqual(["/usr/bin/boardreadyops"]);
  });

  it("falls back to npx with a fixed package version when boardreadyops is missing", () => {
    const code = `
import json
from boardreadyops_backend import NPX_PACKAGE, find_boardreadyops
def which(name, path=None):
    if name == "npx":
        return "/usr/bin/npx"
    return None
print(json.dumps({"cmd": find_boardreadyops({"PATH": "/usr/bin"}, which=which), "pkg": NPX_PACKAGE}))
`;
    const result = runPython(code);
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as { cmd: string[]; pkg: string };
    expect(parsed.cmd).toEqual(["/usr/bin/npx", "--yes", parsed.pkg]);
    expect(parsed.pkg).toMatch(/^boardreadyops@\d+\.\d+\.\d+$/);
  });

  it("reports nothing installed when neither boardreadyops nor npx is available", () => {
    const code = `
import json
from boardreadyops_backend import find_boardreadyops, missing_tool_message
which = lambda name, path=None: None
print(json.dumps({"cmd": find_boardreadyops({}, which=which), "msg": missing_tool_message()}))
`;
    const result = runPython(code);
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as { cmd: string[] | null; msg: string };
    expect(parsed.cmd).toBeNull();
    expect(parsed.msg).toContain("BoardReadyOps is not installed");
    expect(parsed.msg).toContain("npm install -g boardreadyops");
    expect(parsed.msg).toContain("does not install software");
  });

  it("offers to stop when unsaved board changes are detected", () => {
    const code = `
import json
from boardreadyops_check import confirm_unsaved_changes
from pathlib import Path
calls = []
def ask(title, message):
    calls.append({"title": title, "message": message})
    return False
continued = confirm_unsaved_changes(
    Path("/tmp/demo.kicad_pcb"),
    "demo.kicad_pcb",
    titles=["demo.kicad_pcb * — PCB Editor"],
    ask=ask,
)
print(json.dumps({"continued": continued, "calls": calls}))
`;
    const result = runPython(code);
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as {
      continued: boolean;
      calls: Array<{ title: string; message: string }>;
    };
    expect(parsed.continued).toBe(false);
    expect(parsed.calls).toHaveLength(1);
    const call = parsed.calls[0]!;
    expect(call.message).toContain("last saved version");
    expect(call.message).toContain("Continue with the last saved version?");
  });

  it("reports a failed run with the last output lines and the full log path", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bro-kicad-spaces åäö-"));
    const boardDir = path.join(tempRoot, "Board Project åäö");
    fs.mkdirSync(boardDir, { recursive: true });
    const boardFile = path.join(boardDir, "demo board åäö.kicad_pcb");
    fs.writeFileSync(boardFile, "(kicad_pcb (version 20240108))\n");

    const code = `
import json, subprocess
from pathlib import Path
from boardreadyops_check import run_for_board

messages = []
opened = []

def which(name, path=None):
    if name == "boardreadyops":
        return ${pyQuote(path.join(tempRoot, "bin", "boardreadyops"))}
    return None

def runner(command, cwd, capture_output, text, check, shell):
    return subprocess.CompletedProcess(command, 2, "stdout line 1\\nstdout line 2\\n", "stderr line 1\\n")

def show(title, message, is_error):
    messages.append({"title": title, "message": message, "is_error": is_error})

def popen(command, shell, stdout, stderr):
    opened.append(command)

exit_code = run_for_board(
    ${pyQuote(boardFile)},
    env={"PATH": "/usr/bin"},
    which=which,
    runner=runner,
    popen=popen,
    ask=lambda title, message: True,
    show=show,
    titles=["${path.basename(boardFile)} — PCB Editor"],
    output_base=Path(${pyQuote(tempRoot)}),
)
print(json.dumps({"exit_code": exit_code, "messages": messages, "opened": opened}))
`;
    const result = runPython(code);
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as {
      exit_code: number;
      messages: Array<{ title: string; message: string; is_error: boolean }>;
      opened: string[][];
    };

    expect(parsed.exit_code).toBe(2);
    expect(parsed.opened).toHaveLength(0);
    expect(parsed.messages).toHaveLength(1);
    const message = parsed.messages[0]!;
    expect(message.is_error).toBe(true);
    expect(message.message).toContain("exited with code 2");
    expect(message.message).toContain("stdout line 2");
    expect(message.message).toContain("stderr line 1");
    expect(message.message).toContain("Full log:");

    const logMatch = message.message.match(/Full log: (.+)$/m);
    expect(logMatch).not.toBeNull();
    const logPath = logMatch?.[1] ?? "";
    expect(fs.existsSync(logPath)).toBe(true);
    const log = fs.readFileSync(logPath, "utf8");
    expect(log).toContain("Exit code: 2");
    expect(log).toContain("stdout line 2");
    expect(log).toContain("stderr line 1");
  });

  it("opens the report for paths with spaces and non-ASCII letters", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bro kicad Café-"));
    const boardDir = path.join(tempRoot, "Проект плата");
    fs.mkdirSync(boardDir, { recursive: true });
    const boardFile = path.join(boardDir, "плата обзор.kicad_pcb");
    fs.writeFileSync(boardFile, "(kicad_pcb (version 20240108))\n");

    const code = `
import json, subprocess
from pathlib import Path
from boardreadyops_check import run_for_board

opened = []
commands = []

def which(name, path=None):
    if name == "boardreadyops":
        return "/opt/tools/boardreadyops"
    return None

def runner(command, cwd, capture_output, text, check, shell):
    commands.append(command)
    html = Path(command[command.index("--html") + 1])
    json_path = Path(command[command.index("--json") + 1])
    html.parent.mkdir(parents=True, exist_ok=True)
    html.write_text("<html>ok</html>", encoding="utf-8")
    json_path.write_text("{}", encoding="utf-8")
    return subprocess.CompletedProcess(command, 0, "ok\\n", "")

def popen(command, shell, stdout, stderr):
    opened.append({"command": command, "shell": shell})

exit_code = run_for_board(
    ${pyQuote(boardFile)},
    env={"PATH": "/usr/bin"},
    which=which,
    runner=runner,
    popen=popen,
    ask=lambda title, message: True,
    show=lambda title, message, is_error: None,
    titles=[],
    output_base=Path(${pyQuote(tempRoot)}),
)
print(json.dumps({"exit_code": exit_code, "opened": opened, "commands": commands}))
`;
    const result = runPython(code);
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as {
      exit_code: number;
      opened: Array<{ command: string[]; shell: boolean }>;
      commands: string[][];
    };

    expect(parsed.exit_code).toBe(0);
    expect(parsed.commands).toHaveLength(1);
    const command = parsed.commands[0]!;
    expect(command[0]).toBe("/opt/tools/boardreadyops");
    expect(command[1]).toBe("run");
    expect(command[2]).toBe(boardDir);
    expect(command).toContain("--html");
    expect(command).toContain("--json");
    expect(command).toContain("--quiet");
    expect(command).toContain("--color");
    expect(command).toContain("never");

    expect(parsed.opened).toHaveLength(1);
    const opened = parsed.opened[0]!;
    expect(opened.shell).toBe(false);
    const openedPath = opened.command[opened.command.length - 1] ?? "";
    expect(openedPath).toContain("boardreadyops-report.html");
    expect(fs.existsSync(openedPath)).toBe(true);
  });

  it("builds a Windows open command with rundll32 and the plain path", () => {
    const code = `
import json
from pathlib import Path
from boardreadyops_backend import open_command
cmd = open_command(Path(r"C:\\Users\\Åsa\\My Boards\\board readyops.html"), "win32", {"SystemRoot": r"C:\\Windows"})
print(json.dumps(cmd))
`;
    const result = runPython(code);
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout.trim()) as string[];
    expect(parsed[0]).toBe(String.raw`C:\Windows\System32\rundll32.exe`);
    expect(parsed[1]).toBe("url.dll,FileProtocolHandler");
    expect(parsed[2]).toBe(String.raw`C:\Users\Åsa\My Boards\board readyops.html`);
  });
});
