"""KiCad IPC action: run BoardReadyOps on the open board and open the report."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Callable

from boardreadyops_backend import (
    build_command,
    detect_unsaved_from_titles,
    failure_message,
    find_boardreadyops,
    is_success,
    list_window_titles,
    log_path_for_run,
    missing_tool_message,
    open_file,
    pick_output_dir,
    plan_paths,
    resolve_board_dir,
    run_boardreadyops,
    unsaved_changes_message,
)


def _show_message_tk(title: str, message: str, is_error: bool) -> None:
    import tkinter
    from tkinter import messagebox

    root = tkinter.Tk()
    root.withdraw()
    try:
        if is_error:
            messagebox.showerror(title, message)
        else:
            messagebox.showinfo(title, message)
    finally:
        root.destroy()


def _ask_tk(title: str, message: str) -> bool:
    import tkinter
    from tkinter import messagebox

    root = tkinter.Tk()
    root.withdraw()
    try:
        return bool(messagebox.askokcancel(title, message))
    finally:
        root.destroy()


def _show_message_xmessage(title: str, message: str) -> None:
    command = ["xmessage", "-center", "-title", title, message]
    try:
        subprocess.run(command, check=False, shell=False, capture_output=True, text=True)
    except OSError:
        return


def _ask_xmessage(title: str, message: str) -> bool:
    command = [
        "xmessage",
        "-center",
        "-title",
        title,
        "-buttons",
        "Continue:0,Stop:1",
        message,
    ]
    try:
        completed = subprocess.run(
            command,
            check=False,
            shell=False,
            capture_output=True,
            text=True,
        )
    except OSError:
        return False
    return completed.returncode == 0


def _escape_osascript(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\"')


def _show_message_macos(title: str, message: str) -> None:
    script = (
        'display dialog "' + _escape_osascript(message) + '" '
        'with title "' + _escape_osascript(title) + '" buttons {"OK"} default button "OK"'
    )
    command = ["osascript", "-e", script]
    try:
        subprocess.run(command, check=False, shell=False, capture_output=True, text=True)
    except OSError:
        return


def _ask_macos(title: str, message: str) -> bool:
    script = (
        'display dialog "' + _escape_osascript(message) + '" '
        'with title "' + _escape_osascript(title) + '" '
        'buttons {"Stop", "Continue"} default button "Continue" cancel button "Stop"'
    )
    command = ["osascript", "-e", script]
    try:
        completed = subprocess.run(
            command,
            check=False,
            shell=False,
            capture_output=True,
            text=True,
        )
    except OSError:
        return False
    return completed.returncode == 0


def _show_message_windows(title: str, message: str, is_error: bool) -> None:
    import ctypes

    icon = 0x10 if is_error else 0x40
    ctypes.windll.user32.MessageBoxW(0, message, title, icon)


def _ask_windows(title: str, message: str) -> bool:
    import ctypes

    # MB_OKCANCEL = 1, IDOK = 1
    result = ctypes.windll.user32.MessageBoxW(0, message, title, 1)
    return int(result) == 1


def show_message(title: str, message: str, is_error: bool = False) -> None:
    """Show a user-facing message. Never raises for missing UI tools."""
    if sys.platform == "win32":
        try:
            _show_message_windows(title, message, is_error)
            return
        except OSError:
            return
    if sys.platform == "darwin":
        _show_message_macos(title, message)
        return
    try:
        _show_message_tk(title, message, is_error)
        return
    except (ImportError, RuntimeError, OSError):
        _show_message_xmessage(title, message)


def ask_continue(title: str, message: str) -> bool:
    """Ask the user whether to continue. Returns False on cancel or UI failure."""
    if sys.platform == "win32":
        try:
            return _ask_windows(title, message)
        except OSError:
            return False
    if sys.platform == "darwin":
        return _ask_macos(title, message)
    try:
        return _ask_tk(title, message)
    except (ImportError, RuntimeError, OSError):
        return _ask_xmessage(title, message)


def get_board_filename_from_kicad() -> str:
    """Read the active board filename from a running KiCad instance."""
    from kipy import KiCad

    kicad = KiCad()
    board = kicad.get_board()
    return board.document.board_filename


def confirm_unsaved_changes(
    board_path: Path,
    board_name: str,
    titles: list[str] | None = None,
    ask: Callable[[str, str], bool] = ask_continue,
    title_lister: Callable[[], list[str]] = list_window_titles,
) -> bool:
    """Return True when the check should continue."""
    actual_titles = titles if titles is not None else title_lister()
    if not detect_unsaved_from_titles(actual_titles, board_name):
        return True
    return ask("BoardReadyOps", unsaved_changes_message(board_path))


def run_for_board(
    board_filename: str,
    env: dict[str, str] | None = None,
    which: Callable[[str, str | None], str | None] = shutil.which,
    runner: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
    popen: Callable[..., object] = subprocess.Popen,
    ask: Callable[[str, str], bool] = ask_continue,
    show: Callable[[str, str, bool], None] = show_message,
    titles: list[str] | None = None,
    title_lister: Callable[[], list[str]] = list_window_titles,
    output_base: Path | None = None,
) -> int:
    """Execute the action for a board file path. Returns process-style exit code."""
    board_path = Path(board_filename).expanduser().resolve()
    board_dir = resolve_board_dir(str(board_path))
    board_name = board_path.name

    if not confirm_unsaved_changes(board_path, board_name, titles=titles, ask=ask, title_lister=title_lister):
        return 0

    executable = find_boardreadyops(env, which=which)
    if executable is None:
        show("BoardReadyOps", missing_tool_message(), True)
        return 3

    output_dir = pick_output_dir(output_base)
    html_path, json_path, log_path = plan_paths(output_dir)
    command = build_command(executable, board_dir, html_path, json_path)
    result = run_boardreadyops(command, board_dir, log_path, run=runner)

    if is_success(result.exit_code) and html_path.exists():
        open_file(html_path, sys.platform, env=env or os.environ, popen=popen)
        return result.exit_code

    show("BoardReadyOps check failed", failure_message(result), True)
    return result.exit_code


def _board_filename(argv: list[str]) -> str:
    if argv:
        return argv[0]
    return get_board_filename_from_kicad()


def main(argv: list[str] | None = None) -> int:
    """Entry point used by KiCad."""
    selected_argv = sys.argv[1:] if argv is None else argv
    try:
        board_filename = _board_filename(selected_argv)
    except Exception as error:
        show_message("BoardReadyOps", f"Could not read the open board from KiCad.\n\n{error}", True)
        return 2

    if not board_filename:
        show_message("BoardReadyOps", "No board is open in KiCad.", True)
        return 2

    return run_for_board(board_filename, env=dict(os.environ))


if __name__ == "__main__":
    raise SystemExit(main())
