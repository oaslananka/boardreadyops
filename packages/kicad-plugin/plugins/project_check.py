"""Finds BoardReadyOps, runs it on a project and says what came out of it.

Nothing in this file needs KiCad or a window, so the tests can use all of it.
"""

from __future__ import annotations

import os
import re
import shutil
import signal
import subprocess  # nosec B404 - starting BoardReadyOps is the purpose of this file
import sys
import tempfile
import threading
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

VERSION = "1.75.0"  # x-release-please-version
PACKAGE = f"boardreadyops@{VERSION}"
REPORT_NAME = "board-report.html"
RESULT_NAME = "result.json"
LOG_NAME = "check.log"

# 0: nothing blocks an order, 1: something does, 5: a required check did not run. All three have a report.
RESULT_CODES = (0, 1, 5)
SHOWN_LINES = 12

_BATCH_SCRIPT = re.compile(r'%~?dp0%?\\([^"%]+\.[cm]?js)"')

INSTALL_TEXT = (
    "BoardReadyOps is not installed, and this button does not install anything.\n\n"
    "1. Install Node.js 24 from https://nodejs.org\n"
    "2. In a terminal: npm install --global boardreadyops\n"
    "3. Start KiCad again, so that it finds the new program."
)
OLD_VERSION_TEXT = (
    "This version of BoardReadyOps cannot write the board report yet.\n\n"
    "Update it in a terminal: npm install --global boardreadyops@latest"
)


@dataclass(frozen=True)
class CheckResult:
    """The end of one check. `report` is missing when `problem` says why."""

    report: Path | None = None
    problem: str = ""
    stopped: bool = False


def search_path(environment: Mapping[str, str], home: Path, platform: str = sys.platform) -> str:
    """The folders to look in for programs.

    KiCad does not see the changes that a shell profile makes when it is started from the desktop. On macOS and
    Linux the usual folders of Node.js are therefore added.
    """
    folders = [folder for folder in environment.get("PATH", "").split(os.pathsep) if folder]
    if platform != "win32":
        folders += ["/opt/homebrew/bin", "/usr/local/bin"]
        folders += [str(home / place) for place in (".local/bin", ".npm-global/bin", ".volta/bin")]
        versions = (home / ".nvm/versions/node").glob("v*/bin")
        folders += [str(folder) for folder in sorted(versions, key=_version_of, reverse=True)]
    return os.pathsep.join(dict.fromkeys(folders))


def _version_of(folder: Path) -> list[int]:
    return [int(number) for number in re.findall(r"\d+", folder.parent.name)]


def find_program(path: str) -> list[str] | None:
    """The start of the command: an installed BoardReadyOps, else npx with a fixed version, else nothing."""
    installed = _program("boardreadyops", path)
    if installed:
        return installed
    npx = _program("npx", path)
    return [*npx, "--yes", PACKAGE] if npx else None


def _program(name: str, path: str) -> list[str] | None:
    found = shutil.which(name, path=path)
    if not found:
        return None
    program = Path(found)
    return _behind_batch_file(program, path) if program.suffix.lower() in (".cmd", ".bat") else [found]


def _behind_batch_file(batch: Path, path: str) -> list[str] | None:
    """The JavaScript file that a `.cmd` file of npm or pnpm starts.

    Windows runs a `.cmd` file with a shell, which gives characters such as `&` in a folder name a meaning of their own.
    """
    node = shutil.which("node", path=os.pathsep.join([str(batch.parent), path]))
    named = _BATCH_SCRIPT.findall(batch.read_text(encoding="utf-8", errors="replace"))
    scripts = [batch.parent.joinpath(*place.split("\\")) for place in named if not place.endswith("npm-prefix.js")]
    script = next((place for place in scripts if place.is_file()), None)
    return [node, str(script)] if node and script else None


def check_command(program: Sequence[str], project: Path, output: Path, kicad_cli: str = "") -> list[str]:
    """The whole command as a list, so that no character in a path has a meaning."""
    command = [
        *program,
        "run",
        str(project),
        "--html",
        str(output / REPORT_NAME),
        "--json",
        str(output / RESULT_NAME),
    ]
    # A board can come from anybody, so the check runs no code from its folder and writes nothing there.
    command += ["--safe-mode", "--quiet", "--color", "never"]
    return [*command, "--kicad-cli", kicad_cli] if kicad_cli else command


def output_folder() -> Path:
    """A new folder outside the project that only this user can read."""
    return Path(tempfile.mkdtemp(prefix="boardreadyops-"))


class ProjectCheck:
    """One run of BoardReadyOps that can be stopped."""

    def __init__(self, project: Path, output: Path, path: str, kicad_cli: str = "") -> None:
        self._project = project
        self._output = output
        self._path = path
        self._kicad_cli = kicad_cli
        self._process: subprocess.Popen[bytes] | None = None
        self._stopped = False
        self._lock = threading.Lock()

    def run(self) -> CheckResult:
        """Runs the check to its end. Call it outside the thread that draws the window."""
        program = find_program(self._path)
        if program is None:
            return CheckResult(problem=INSTALL_TEXT)
        log = self._output / LOG_NAME
        command = check_command(program, self._project, self._output, self._kicad_cli)
        try:
            with log.open("wb") as stream:
                code = self._wait_for(command, stream)
        except OSError as error:
            return CheckResult(problem=f"BoardReadyOps could not be started: {error}")
        if self._stopped:
            return CheckResult(stopped=True)
        return self._result(code, log)

    def stop(self) -> None:
        """Ends BoardReadyOps and the KiCad command line that it started."""
        with self._lock:
            self._stopped = True
            process = self._process
        if process is None or process.poll() is not None:
            return
        if sys.platform == "win32":
            # A fixed Windows program, a list of arguments and no shell.
            subprocess.run(  # nosec B603
                [str(_system_folder() / "taskkill.exe"), "/PID", str(process.pid), "/T", "/F"],
                check=False,
                **_quiet(),
            )
        else:
            os.killpg(process.pid, signal.SIGTERM)

    def _wait_for(self, command: Sequence[str], stream) -> int:
        environment = {**os.environ, "PATH": self._path}
        with self._lock:
            if self._stopped:
                return -1
            # The program that the user installed, a list of arguments and no shell.
            self._process = subprocess.Popen(  # nosec B603
                command,
                cwd=self._output,
                env=environment,
                stdin=subprocess.DEVNULL,
                stdout=stream,
                stderr=subprocess.STDOUT,
                **_own_group(),
            )
        return self._process.wait()

    def _result(self, code: int, log: Path) -> CheckResult:
        report = self._output / REPORT_NAME
        if code in RESULT_CODES and report.is_file():
            return CheckResult(report=report)
        said = log.read_text(encoding="utf-8", errors="replace").strip()
        if "unknown option '--" in said:
            return CheckResult(problem=OLD_VERSION_TEXT)
        last = "\n".join(said.splitlines()[-SHOWN_LINES:]) or "It wrote no message."
        return CheckResult(problem=f"The check ended with exit code {code}.\n\n{last}\n\nThe whole output: {log}")


def _system_folder() -> Path:
    """The folder of the Windows programs, from Windows itself and not from a variable that anybody can set."""
    import ctypes

    name = ctypes.create_unicode_buffer(260)
    ctypes.windll.kernel32.GetSystemDirectoryW(name, len(name))
    return Path(name.value)


def _quiet() -> dict[str, int]:
    """No console window on Windows. KiCad starts plugins without one."""
    return {"creationflags": subprocess.CREATE_NO_WINDOW} if sys.platform == "win32" else {}


def _own_group() -> dict[str, object]:
    return _quiet() if sys.platform == "win32" else {"start_new_session": True}


_FILE_HEAD = re.compile(r"\((?:version|generator|generator_version)\s[^()]*\)")
_TOKEN = re.compile(r'"(?:\\.|[^"\\])*"|[()]|[^\s()"]+')
_FORMAT = re.compile(r"\(version\s+(\d+)\)")


def has_unsaved_changes(opened: str, saved: str) -> bool | None:
    """Compares the board in KiCad with its file.

    KiCad gives the open board with other line breaks than it writes to the file, and repeats the head of the file in
    every footprint, so both are left out. The order of tracks can change every time KiCad opens the board. A file of
    an older KiCad looks different even without a change. The answer is None then.
    """
    if _format_of(opened) != _format_of(saved):
        return None
    return _items(opened) != _items(saved)


def _format_of(text: str) -> str | None:
    found = _FORMAT.search(text)
    return found.group(1) if found else None


def _items(text: str) -> list[str]:
    """The footprints, tracks and other parts of a board file, in an order that does not depend on the file."""
    items: list[str] = []
    item: list[str] = []
    depth = 0
    for part in _TOKEN.findall(_FILE_HEAD.sub("", text)):
        depth += (part == "(") - (part == ")")
        item.append(part)
        if depth == 1:
            items.append(" ".join(item))
            item = []
    return sorted(items)
