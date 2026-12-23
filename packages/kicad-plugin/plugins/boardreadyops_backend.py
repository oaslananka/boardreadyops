"""Pure logic for the BoardReadyOps KiCad action.

This module has no KiCad or UI imports so it can be unit-tested on any machine.
"""

from __future__ import annotations

import ntpath
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Mapping, Sequence

NPX_PACKAGE = "boardreadyops@1.75.0"
REPORT_HTML_NAME = "boardreadyops-report.html"
REPORT_JSON_NAME = "boardreadyops-report.json"
LOG_NAME = "boardreadyops-run.log"
OUTPUT_TAIL_LINES = 40

EXIT_CODE_HINTS = {
    2: "Configuration or usage error.",
    3: "Environment error (a required external tool is missing).",
    4: "Internal runner error.",
    5: "One or more checks could not run.",
}

INSTALL_HELP = (
    "BoardReadyOps is not installed.\n\n"
    "Install it so the 'boardreadyops' command is on PATH:\n"
    "  npm install -g boardreadyops\n\n"
    "Or install Node.js so 'npx' is available. The plugin can then run:\n"
    "  npx --yes " + NPX_PACKAGE + "\n\n"
    "The plugin does not install software."
)


@dataclass(frozen=True)
class RunResult:
    exit_code: int
    stdout: str
    stderr: str
    command: list[str]
    log_path: Path


def find_boardreadyops(
    env: Mapping[str, str] | None = None,
    which: Callable[[str, str | None], str | None] = shutil.which,
) -> list[str] | None:
    """Return the command prefix for BoardReadyOps, or None when unavailable."""
    search_path = None if env is None else env.get("PATH")
    boardreadyops = which("boardreadyops", path=search_path)
    if boardreadyops:
        return [boardreadyops]
    npx = which("npx", path=search_path)
    if npx:
        return [npx, "--yes", NPX_PACKAGE]
    return None


def build_command(
    executable: Sequence[str],
    board_dir: Path,
    html_path: Path,
    json_path: Path,
) -> list[str]:
    """Build the boardreadyops run command as an argument list."""
    return [
        *executable,
        "run",
        str(board_dir),
        "--html",
        str(html_path),
        "--json",
        str(json_path),
        "--quiet",
        "--color",
        "never",
    ]


def resolve_board_dir(board_filename: str) -> Path:
    """Return the project directory containing the saved board file."""
    return Path(board_filename).expanduser().resolve().parent


def pick_output_dir(base: Path | None = None) -> Path:
    """Create a fresh directory for report files."""
    root = Path(tempfile.gettempdir()) if base is None else base
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    path = root / f"boardreadyops-kicad-{stamp}-{os.getpid()}"
    path.mkdir(parents=True, exist_ok=False)
    return path


def tail_lines(text: str, limit: int = OUTPUT_TAIL_LINES) -> str:
    """Return the last non-empty-trailing block of text."""
    lines = text.splitlines()
    if len(lines) <= limit:
        return "\n".join(lines)
    kept = lines[len(lines) - limit :]
    return "\n".join(kept)


def _format_command(command: Sequence[str]) -> str:
    return " ".join(command)


def write_log(
    log_path: Path,
    command: Sequence[str],
    exit_code: int,
    stdout: str,
    stderr: str,
) -> None:
    """Write a plain-text log for troubleshooting."""
    content = (
        "BoardReadyOps KiCad plugin log\n"
        f"Command: {_format_command(command)}\n"
        f"Exit code: {exit_code}\n"
        "\n"
        "=== stdout ===\n"
        f"{stdout}\n"
        "\n"
        "=== stderr ===\n"
        f"{stderr}\n"
    )
    log_path.write_text(content, encoding="utf-8")


def run_boardreadyops(
    command: Sequence[str],
    cwd: Path,
    log_path: Path,
    run: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> RunResult:
    """Run BoardReadyOps without a shell and capture its output."""
    completed = run(
        list(command),
        cwd=str(cwd),
        capture_output=True,
        text=True,
        check=False,
        shell=False,
    )
    stdout = completed.stdout or ""
    stderr = completed.stderr or ""
    write_log(log_path, command, completed.returncode, stdout, stderr)
    return RunResult(
        exit_code=completed.returncode,
        stdout=stdout,
        stderr=stderr,
        command=list(command),
        log_path=log_path,
    )


def is_success(exit_code: int) -> bool:
    """Return True when the run produced a usable report."""
    return exit_code in (0, 1)


def exit_code_message(exit_code: int) -> str:
    """Human explanation for a non-success exit code."""
    hint = EXIT_CODE_HINTS.get(exit_code)
    if hint is None:
        return f"BoardReadyOps exited with code {exit_code}."
    return f"BoardReadyOps exited with code {exit_code}. {hint}"


def combined_output(result: RunResult) -> str:
    """Join stdout and stderr for display."""
    parts = [part for part in (result.stdout.strip(), result.stderr.strip()) if part]
    return "\n".join(parts)


def failure_message(result: RunResult) -> str:
    """Build a user-facing error message with output tail and log location."""
    tail = tail_lines(combined_output(result))
    details = tail if tail else "(no output)"
    return (
        f"{exit_code_message(result.exit_code)}\n\n"
        f"Last output lines:\n{details}\n\n"
        f"Full log: {result.log_path}"
    )


def missing_tool_message() -> str:
    """Message shown when neither boardreadyops nor npx is available."""
    return INSTALL_HELP


def unsaved_changes_message(board_path: Path) -> str:
    """Warning shown when the board may have unsaved changes."""
    return (
        "The board may have unsaved changes.\n\n"
        "BoardReadyOps will read the last saved version of this file:\n"
        f"{board_path}\n\n"
        "Save the board first if you want the check to include recent changes.\n"
        "Continue with the last saved version?"
    )


def report_path_for_open(output_dir: Path) -> Path:
    """Default HTML report path inside the output directory."""
    return output_dir / REPORT_HTML_NAME


def json_path_for_run(output_dir: Path) -> Path:
    """Default JSON report path inside the output directory."""
    return output_dir / REPORT_JSON_NAME


def log_path_for_run(output_dir: Path) -> Path:
    """Default log path inside the output directory."""
    return output_dir / LOG_NAME


def plan_paths(output_dir: Path) -> tuple[Path, Path, Path]:
    """Return (html, json, log) paths for a run."""
    return (
        report_path_for_open(output_dir),
        json_path_for_run(output_dir),
        log_path_for_run(output_dir),
    )


def windows_system_root(env: Mapping[str, str]) -> str:
    """Return the Windows system root for locating rundll32."""
    return env.get("SystemRoot", r"C:\Windows")


def open_command(
    file_path: Path,
    platform_name: str,
    env: Mapping[str, str] | None = None,
) -> list[str]:
    """Return an argv list that opens a file with the OS default handler."""
    resolved = str(file_path)
    if platform_name == "win32":
        source = {} if env is None else env
        root = windows_system_root(source)
        rundll32 = ntpath.join(root, "System32", "rundll32.exe")
        return [rundll32, "url.dll,FileProtocolHandler", resolved]
    if platform_name == "darwin":
        return ["/usr/bin/open", resolved]
    return ["xdg-open", resolved]


def open_file(
    file_path: Path,
    platform_name: str,
    env: Mapping[str, str] | None = None,
    popen: Callable[..., object] = subprocess.Popen,
) -> bool:
    """Open a file without a shell. Returns False when launch fails."""
    command = open_command(file_path, platform_name, env)
    try:
        popen(
            command,
            shell=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except OSError:
        return False
    return True


def detect_unsaved_from_titles(titles: Sequence[str], board_name: str) -> bool:
    """Best-effort unsaved detection from window titles.

    KiCad marks modified documents with an asterisk in the window title.
    """
    if not board_name:
        return False
    for title in titles:
        if board_name in title and "*" in title:
            return True
    return False


def format_window_title_command() -> list[str]:
    """Command to list window titles on X11 systems."""
    return ["wmctrl", "-l"]


def parse_window_titles(wmctrl_output: str) -> list[str]:
    """Extract window titles from wmctrl -l output."""
    titles: list[str] = []
    for line in wmctrl_output.splitlines():
        parts = line.split(None, 3)
        if len(parts) == 4:
            titles.append(parts[3])
    return titles


def list_window_titles(
    run: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> list[str]:
    """Return X11 window titles, or an empty list when unavailable."""
    command = format_window_title_command()
    try:
        completed = run(
            command,
            capture_output=True,
            text=True,
            check=False,
            shell=False,
        )
    except OSError:
        return []
    if completed.returncode != 0:
        return []
    return parse_window_titles(completed.stdout or "")
