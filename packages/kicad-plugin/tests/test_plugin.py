"""Tests of the KiCad button. They need neither KiCad nor BoardReadyOps, only Python and Node.js.

python -m unittest discover packages/kicad-plugin/tests
"""

import hashlib
import importlib.util
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
import zipfile
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "plugins"))

import check_board
import project_check
import windows

NODE_FOLDER = str(Path(shutil.which("node") or "").parent)
# A folder name that is hard for a command line: spaces, other alphabets and signs with a meaning in a shell.
HARD_NAME = "Kart Ölçü & 基板 %PATH% 'test'"

FAKE_PROGRAM = """#!/usr/bin/env node
const fs = require("node:fs");
const words = process.argv.slice(2);
const after = (name) => words[words.indexOf(name) + 1];
const project = after("run");
const wish = JSON.parse(fs.readFileSync(project + "/wish.json", "utf8"));
fs.writeFileSync(project + "/words.json", JSON.stringify(words));
if (wish.says) console.error(wish.says);
if (wish.report) fs.writeFileSync(after("--html"), "<!doctype html>");
if (wish.waits) {
  const child = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
  fs.writeFileSync(project + "/child.txt", String(child.pid));
  setInterval(() => {}, 1000);
} else process.exitCode = wish.code;
"""


def install(folder: Path, name: str, script: str, text: str) -> None:
    """Puts a program into a folder in the way npm does."""
    file = folder / "node_modules" / script
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text, encoding="utf-8", newline="\n")
    if sys.platform == "win32":
        inner = script.replace("/", "\\")
        lines = ["@ECHO off", f'"%dp0%\\node.exe"  "%dp0%\\node_modules\\{inner}" %*']
        (folder / f"{name}.cmd").write_text("\r\n".join(lines), encoding="utf-8")
    else:
        file.chmod(0o755)
        (folder / name).symlink_to(file)


def is_running(pid: int) -> bool:
    if sys.platform == "win32":
        import ctypes

        handle = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)
        if not handle:
            return False
        code = ctypes.c_ulong()
        ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(code))
        ctypes.windll.kernel32.CloseHandle(handle)
        return code.value == 259
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    if not sys.platform.startswith("linux") or not Path("/proc/self/stat").is_file():
        # Other POSIX systems (or Linux without procfs) only have the signal probe.
        return True
    try:
        return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0] != "Z"
    except (FileNotFoundError, ProcessLookupError):
        # The child can be reaped after the signal probe but before reading its state.
        return False


def wait_until(happened, seconds: float = 15) -> bool:
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if happened():
            return True
        time.sleep(0.05)
    return False


class ProcessStateProbe(unittest.TestCase):
    def test_disappearing_process_is_not_running(self) -> None:
        with (
            mock.patch.object(sys, "platform", "linux"),
            mock.patch.object(os, "kill"),
            mock.patch.object(Path, "is_file", autospec=True, return_value=True) as available,
        ):
            for error in (FileNotFoundError(2, "No such file"), ProcessLookupError(3, "No such process")):
                with self.subTest(error=error), mock.patch.object(Path, "read_text", side_effect=error):
                    self.assertFalse(is_running(1234))
            self.assertEqual(available.call_args_list, [mock.call(Path("/proc/self/stat"))] * 2)

    def test_live_and_zombie_states_remain_distinct(self) -> None:
        with (
            mock.patch.object(sys, "platform", "linux"),
            mock.patch.object(os, "kill"),
            mock.patch.object(Path, "is_file", return_value=True),
        ):
            for status, running in (("S", True), ("Z", False)):
                with self.subTest(status=status), mock.patch.object(Path, "read_text", return_value=f"1234 (child) {status} 1"):
                    self.assertEqual(is_running(1234), running)

    def test_unexpected_process_state_error_is_not_hidden(self) -> None:
        with (
            mock.patch.object(sys, "platform", "linux"),
            mock.patch.object(os, "kill"),
            mock.patch.object(Path, "is_file", return_value=True),
            mock.patch.object(Path, "read_text", side_effect=PermissionError(13, "Permission denied")),
            self.assertRaises(PermissionError),
        ):
            is_running(1234)

    def test_other_posix_uses_signal_probe_without_procfs(self) -> None:
        with (
            mock.patch.object(sys, "platform", "darwin"),
            mock.patch.object(os, "kill") as probe,
            mock.patch.object(Path, "is_file") as available,
            mock.patch.object(Path, "read_text") as read,
        ):
            self.assertTrue(is_running(1234))
            probe.assert_called_once_with(1234, 0)
            available.assert_not_called()
            read.assert_not_called()

    def test_linux_without_procfs_uses_signal_probe(self) -> None:
        with (
            mock.patch.object(sys, "platform", "linux"),
            mock.patch.object(os, "kill"),
            mock.patch.object(Path, "is_file", return_value=False),
            mock.patch.object(Path, "read_text") as read,
        ):
            self.assertTrue(is_running(1234))
            read.assert_not_called()

    def test_initial_signal_probe_detects_disappearance(self) -> None:
        with (
            mock.patch.object(sys, "platform", "linux"),
            mock.patch.object(os, "kill", side_effect=ProcessLookupError(3, "No such process")),
            mock.patch.object(Path, "is_file") as available,
            mock.patch.object(Path, "read_text") as read,
        ):
            self.assertFalse(is_running(1234))
            available.assert_not_called()
            read.assert_not_called()


class InTemporaryFolder(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.programs = self.folder / "programs"
        self.output = self.folder / "output"
        self.project = self.folder / HARD_NAME
        for made in (self.programs, self.output, self.project):
            made.mkdir()

    def wish(self, **wish) -> None:
        (self.project / "wish.json").write_text(json.dumps(wish), encoding="utf-8")


class FindsTheProgram(InTemporaryFolder):
    def path(self) -> str:
        return os.pathsep.join([str(self.programs), NODE_FOLDER])

    def test_an_installed_program_comes_first(self) -> None:
        install(self.programs, "boardreadyops", "boardreadyops/cli.js", FAKE_PROGRAM)
        install(self.programs, "npx", "npm/bin/npx-cli.js", "")
        program = project_check.find_program(self.path())
        self.assertIn("boardreadyops", program[-1])
        self.assertNotIn("--yes", program)

    def test_npx_gets_a_fixed_version(self) -> None:
        install(self.programs, "npx", "npm/bin/npx-cli.js", "")
        program = project_check.find_program(str(self.programs) + os.pathsep + NODE_FOLDER)
        self.assertEqual(program[-2:], ["--yes", f"boardreadyops@{project_check.VERSION}"])

    def test_nothing_is_installed(self) -> None:
        self.assertIsNone(project_check.find_program(str(self.programs)))
        result = project_check.ProjectCheck(self.project, self.output, str(self.programs)).run()
        self.assertIsNone(result.report)
        self.assertIn("npm install --global boardreadyops", result.problem)
        self.assertEqual(list(self.output.iterdir()), [])

    def test_a_batch_file_is_not_run_itself(self) -> None:
        script = self.programs / "node_modules/npm/bin/npx-cli.js"
        script.parent.mkdir(parents=True)
        script.touch()
        (script.parent / "npm-prefix.js").touch()
        batch = self.programs / "npx.cmd"
        batch.write_text(
            'SET "NPM_PREFIX_JS=%~dp0\\node_modules\\npm\\bin\\npm-prefix.js"\n'
            'SET "NPX_CLI_JS=%~dp0\\node_modules\\npm\\bin\\npx-cli.js"\n',
            encoding="utf-8",
        )
        program = project_check._behind_batch_file(batch, NODE_FOLDER)
        self.assertEqual(Path(program[1]), script)
        self.assertEqual(Path(program[0]).stem, "node")

    def test_the_usual_folders_of_node_are_searched(self) -> None:
        for version in ("v9.1.0", "v24.2.0"):
            (self.folder / ".nvm/versions/node" / version / "bin").mkdir(parents=True)
        folders = project_check.search_path({"PATH": "/usr/bin"}, self.folder, "darwin").split(os.pathsep)
        self.assertEqual(folders[:3], ["/usr/bin", "/opt/homebrew/bin", "/usr/local/bin"])
        self.assertIn("v24.2.0", folders[-2])
        self.assertIn("v9.1.0", folders[-1])
        self.assertEqual(project_check.search_path({"PATH": "C"}, self.folder, "win32"), "C")


class RunsTheCheck(InTemporaryFolder):
    def setUp(self) -> None:
        super().setUp()
        install(self.programs, "boardreadyops", "boardreadyops/cli.js", FAKE_PROGRAM)
        self.path = os.pathsep.join([str(self.programs), NODE_FOLDER, os.environ["PATH"]])

    def check(self, kicad_cli: str = "") -> project_check.ProjectCheck:
        return project_check.ProjectCheck(self.project, self.output, self.path, kicad_cli)

    def test_every_sign_of_the_path_arrives(self) -> None:
        self.wish(code=0, report=True)
        result = self.check("/kicad cli").run()
        self.assertEqual(result.report, self.output / "board-report.html")
        words = json.loads((self.project / "words.json").read_text(encoding="utf-8"))
        self.assertEqual(words[:2], ["run", str(self.project)])
        self.assertIn("--safe-mode", words)
        self.assertEqual(words[-2:], ["--kicad-cli", "/kicad cli"])

    def test_findings_and_missing_checks_are_results(self) -> None:
        for code in (1, 5):
            self.wish(code=code, report=True)
            self.assertIsNotNone(self.check().run().report, code)

    def test_a_failure_shows_the_last_lines_and_the_log(self) -> None:
        self.wish(code=3, says="\n".join(f"line {number}" for number in range(1, 31)) + "\nKiCad ölçü")
        problem = self.check().run().problem
        self.assertIn("exit code 3", problem)
        self.assertIn("line 30\nKiCad ölçü", problem)
        self.assertNotIn("line 15\n", problem)
        self.assertIn(str(self.output / "check.log"), problem)

    def test_a_result_without_a_report_is_a_failure(self) -> None:
        self.wish(code=1)
        self.assertIn("It wrote no message", self.check().run().problem)

    def test_an_old_version_asks_for_an_update(self) -> None:
        self.wish(code=2, says="error: unknown option '--html'")
        self.assertIn("boardreadyops@latest", self.check().run().problem)

    def test_stop_ends_everything_that_was_started(self) -> None:
        self.wish(waits=True)
        check, results = self.check(), []
        thread = threading.Thread(target=lambda: results.append(check.run()))
        thread.start()
        child = self.project / "child.txt"
        self.assertTrue(wait_until(lambda: child.is_file() and child.read_text()))
        check.stop()
        thread.join(15)
        self.assertTrue(results[0].stopped)
        self.assertTrue(wait_until(lambda: not is_running(int(child.read_text()))))

    def test_stop_before_the_start(self) -> None:
        self.wish(code=0, report=True)
        check = self.check()
        check.stop()
        self.assertTrue(check.run().stopped)
        self.assertFalse((self.project / "words.json").exists())


def board_text(*items: str, version: int = 20260206, indent: str = "\n\t") -> str:
    head = f'(kicad_pcb (version {version}) (generator "pcbnew") (generator_version "10.0")'
    return head + "".join(indent + item for item in items) + "\n)"


FOOTPRINT = '(footprint "R" (at 1 2) (property "Value" "10k (1%)"))'
TRACK = '(segment (start 1 1) (end 2 2) (net "GND"))'
OTHER_TRACK = '(segment (start 5 5) (end 6 6) (net "+5V"))'


class ComparesTheOpenBoard(unittest.TestCase):
    def test_layout_and_order_are_no_change(self) -> None:
        opened = board_text(
            TRACK, OTHER_TRACK, FOOTPRINT.replace(" (at", ' (version 20260206) (generator "pcbnew") (at')
        )
        saved = board_text(FOOTPRINT.replace(" (at", "\n\t\t(at"), OTHER_TRACK, TRACK, indent="\n  ")
        self.assertIs(project_check.has_unsaved_changes(opened, saved), False)

    def test_a_moved_part_is_a_change(self) -> None:
        opened = board_text(FOOTPRINT.replace("1 2", "1 3"), TRACK)
        self.assertIs(project_check.has_unsaved_changes(opened, board_text(FOOTPRINT, TRACK)), True)

    def test_two_swapped_values_are_a_change(self) -> None:
        first, second = FOOTPRINT, FOOTPRINT.replace("1 2", "7 8").replace("10k", "22k")
        opened = board_text(first.replace("10k", "22k"), second.replace("22k", "10k"))
        self.assertIs(project_check.has_unsaved_changes(opened, board_text(first, second)), True)

    def test_an_older_file_gives_no_answer(self) -> None:
        self.assertIsNone(project_check.has_unsaved_changes(board_text(TRACK), board_text(TRACK, version=20240108)))


class FakeKiCad:
    """KiCad as kicad-python shows it: the name of the board and the folder of the project apart."""

    def __init__(self, folder: Path, name: str, text: str, program: str = "") -> None:
        document = SimpleNamespace(project=SimpleNamespace(path=str(folder)), board_filename=name)
        self._board = SimpleNamespace(document=document, get_as_string=lambda: text)
        self._program = program

    def get_board(self):
        return self._board

    def get_kicad_binary_path(self, _name: str) -> str:
        if not self._program:
            raise RuntimeError("not supported")
        return self._program


class PressesTheButton(InTemporaryFolder):
    def setUp(self) -> None:
        super().setUp()
        self.file = self.project / "demo.kicad_pcb"
        self.file.write_text(board_text(TRACK), encoding="utf-8")

    def press(self, board, result=None, may_check=True):
        calls = SimpleNamespace(
            run=mock.Mock(return_value=result), problem=mock.Mock(), opened=mock.Mock(return_value=True)
        )
        with (
            mock.patch.multiple(
                windows,
                may_check_saved_version=mock.Mock(return_value=may_check),
                run_with_window=calls.run,
                show_problem=calls.problem,
                open_report=calls.opened,
            ),
            mock.patch.object(check_board, "output_folder", return_value=self.output),
        ):
            calls.code = check_board.check(board)
        return calls

    def test_kicad_gives_name_and_folder_apart(self) -> None:
        kicad = FakeKiCad(self.project, "demo.kicad_pcb", board_text(TRACK), str(self.file))
        board = check_board.open_board(kicad)
        self.assertEqual((board.file, board.unsaved, board.kicad_cli), (self.file, False, str(self.file)))

    def test_kicad_does_not_name_its_command_line(self) -> None:
        board = check_board.open_board(FakeKiCad(self.project, "demo.kicad_pcb", board_text(TRACK)))
        self.assertEqual(board.kicad_cli, "")

    def test_without_a_board_or_a_file_it_says_what_to_do(self) -> None:
        nothing_open = SimpleNamespace(get_board=mock.Mock(side_effect=OSError))
        with self.assertRaisesRegex(check_board.NoBoardError, "Open a board"):
            check_board.open_board(nothing_open)
        not_saved = FakeKiCad(self.project, "new.kicad_pcb", board_text())
        with self.assertRaisesRegex(check_board.NoBoardError, "Save the board"):
            check_board.open_board(not_saved)

    def test_unsaved_changes_need_a_yes(self) -> None:
        board = check_board.OpenBoard(self.file, True, "")
        self.press(board, may_check=False).run.assert_not_called()
        done = self.press(board, project_check.CheckResult(report=self.file))
        done.opened.assert_called_once_with(self.file)
        self.assertEqual(done.code, 0)

    def test_an_older_file_is_checked_without_a_question(self) -> None:
        board = check_board.OpenBoard(self.file, None, "")
        self.press(board, project_check.CheckResult(report=self.file), may_check=False).opened.assert_called_once()

    def test_stop_opens_and_says_nothing(self) -> None:
        done = self.press(check_board.OpenBoard(self.file, False, ""), project_check.CheckResult(stopped=True))
        done.opened.assert_not_called()
        done.problem.assert_not_called()

    def test_a_failure_is_shown(self) -> None:
        done = self.press(check_board.OpenBoard(self.file, False, ""), project_check.CheckResult(problem="why"))
        done.problem.assert_called_once_with("The board was not checked", "why")
        self.assertEqual(done.code, 1)

    def test_the_time_of_the_file(self) -> None:
        saved = datetime(2026, 12, 23, 14, 32)
        os.utime(self.file, (saved.timestamp(), saved.timestamp()))
        self.assertEqual(check_board.saved_at(self.file, saved), "at 14:32")
        self.assertEqual(check_board.saved_at(self.file, datetime(2026, 12, 24)), "on 2026-12-23 at 14:32")


class WorksWithoutAWindow(InTemporaryFolder):
    def test_the_browser_shows_the_words(self) -> None:
        with (
            mock.patch.multiple(windows, wx=None, output_folder=lambda: self.output),
            mock.patch("webbrowser.open") as opened,
        ):
            windows.show_problem("Not <checked>", "a & b\nsecond line")
            self.assertFalse(windows.may_check_saved_version())
        page = (self.output / "message.html").read_text(encoding="utf-8")
        self.assertEqual(opened.call_count, 2)
        self.assertIn("Save the board in KiCad", page)
        self.assertNotIn("<checked>", page)


class BuildsThePackage(InTemporaryFolder):
    def test_the_package(self) -> None:
        spec = importlib.util.spec_from_file_location("build_plugin", ROOT / "build.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        package = module.build(self.output)
        first = package.read_bytes()
        self.assertEqual(module.build(self.output).read_bytes(), first)
        digest = package.with_name(package.name + ".sha256").read_text(encoding="utf-8")
        self.assertEqual(digest, f"{hashlib.sha256(first).hexdigest()}  {package.name}\n")
        with zipfile.ZipFile(package) as archive:
            names = set(archive.namelist())
            action = json.loads(archive.read("plugins/plugin.json"))["actions"][0]
            metadata = json.loads(archive.read("metadata.json"))
        needed = {action["entrypoint"], *action["icons-light"], *action["icons-dark"], "requirements.txt"}
        # KiCad shows no button when an icon is missing.
        self.assertLessEqual({f"plugins/{name}" for name in needed} | {"resources/icon.png"}, names)
        self.assertFalse([name for name in names if "test" in name or "__pycache__" in name])
        self.assertEqual(metadata["versions"][0]["version"], project_check.VERSION)


if __name__ == "__main__":
    unittest.main()
