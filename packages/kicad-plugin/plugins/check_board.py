"""The button Check board in the PCB editor of KiCad."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import windows
from project_check import ProjectCheck, has_unsaved_changes, output_folder, search_path

# A large board takes KiCad longer than the two seconds that kicad-python waits by default.
KICAD_ANSWERS_WITHIN_MS = 20_000


class NoBoardError(Exception):
    """KiCad has no board with a file. The message says what to do."""


@dataclass(frozen=True)
class OpenBoard:
    """The board in KiCad and what the check has to know about it."""

    file: Path
    unsaved: bool | None
    kicad_cli: str


def open_board(kicad) -> OpenBoard:
    """Asks KiCad for the open board. KiCad gives the name of the file and the folder of the project apart."""
    try:
        board = kicad.get_board()
    except Exception as error:
        raise NoBoardError(f"Open a board in the PCB editor first.\n\nKiCad answered: {error}") from error
    document = board.document
    file = Path(document.project.path, document.board_filename)
    if not document.board_filename or not file.is_file():
        raise NoBoardError("Save the board first. The check reads the saved files of the project.")
    unsaved = has_unsaved_changes(board.get_as_string(), file.read_text(encoding="utf-8"))
    return OpenBoard(file, unsaved, _kicad_cli(kicad))


def _kicad_cli(kicad) -> str:
    """The command line of the KiCad that is open. Several versions can be installed."""
    try:
        program = kicad.get_kicad_binary_path("kicad-cli")
    except Exception:
        return ""
    return program if program and Path(program).is_file() else ""


def saved_at(file: Path, now: datetime) -> str:
    """When the file was saved, in words."""
    time = datetime.fromtimestamp(file.stat().st_mtime)
    return time.strftime("at %H:%M") if time.date() == now.date() else time.strftime("on %Y-%m-%d at %H:%M")


def check(board: OpenBoard) -> int:
    """Checks the project of the board and opens the report."""
    if board.unsaved and not windows.may_check_saved_version():
        return 0
    output = output_folder()
    run = ProjectCheck(board.file.parent, output, search_path(os.environ, Path.home()), board.kicad_cli)
    result = windows.run_with_window(run, board.file.stem, saved_at(board.file, datetime.now()))
    if result.stopped:
        return 0
    if result.report is None:
        windows.show_problem("The board was not checked", result.problem)
        return 1
    if not windows.open_report(result.report):
        windows.show_problem("The report could not be opened", f"Open this file in a browser:\n{result.report}")
    return 0


def main() -> int:
    """KiCad starts this in a process of its own, so KiCad stays usable during the check."""
    try:
        from kipy import KiCad

        return check(open_board(KiCad(timeout_ms=KICAD_ANSWERS_WITHIN_MS)))
    except NoBoardError as error:
        windows.show_problem("There is no board to check", str(error))
    except Exception as error:
        windows.show_problem("The board was not checked", f"{type(error).__name__}: {error}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
