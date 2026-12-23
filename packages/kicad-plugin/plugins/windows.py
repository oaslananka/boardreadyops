"""What the user sees while a check runs, when it needs an answer and when it fails.

KiCad brings wxPython on Windows and macOS, and most Linux packages of KiCad install it. Without it the browser shows
the same words.
"""

from __future__ import annotations

import html
import threading
import webbrowser
from pathlib import Path

from project_check import CheckResult, ProjectCheck, output_folder

try:
    import wx
except ImportError:
    wx = None

NAME = "BoardReadyOps"
UNSAVED_TITLE = "The board has changes that are not saved"
UNSAVED_TEXT = (
    "The check reads the saved files, so it does not see these changes.\n\n"
    "Save the board in KiCad and press Check board again, or check the last saved version."
)


def show_problem(title: str, text: str) -> None:
    """Says what went wrong and what to do. The text can be selected and copied."""
    if wx is None:
        _show_page(title, text)
        return
    app = wx.App()
    window = wx.Dialog(None, title=NAME, style=wx.DEFAULT_DIALOG_STYLE | wx.RESIZE_BORDER)
    words = wx.TextCtrl(window, value=text, style=wx.TE_MULTILINE | wx.TE_READONLY | wx.BORDER_NONE)
    words.SetBackgroundColour(window.GetBackgroundColour())
    words.SetForegroundColour(window.GetForegroundColour())
    words.SetMinSize(window.FromDIP(wx.Size(520, 200)))
    _arrange(window, title, words, 1, window.CreateButtonSizer(wx.CLOSE))
    window.SetEscapeId(wx.ID_CLOSE)
    window.ShowModal()
    window.Destroy()
    app.Destroy()


def may_check_saved_version() -> bool:
    """Asks what to do about unsaved changes. Without a window the answer is to save first."""
    if wx is None:
        _show_page(
            UNSAVED_TITLE, "Save the board in KiCad and press Check board again. The check reads the saved files."
        )
        return False
    app = wx.App()
    window = wx.Dialog(None, title=NAME)
    words = wx.StaticText(window, label=UNSAVED_TEXT)
    words.Wrap(window.FromDIP(420))
    buttons = window.CreateButtonSizer(wx.OK | wx.CANCEL)
    window.FindWindow(wx.ID_OK).SetLabel("Check saved version")
    window.FindWindow(wx.ID_CANCEL).SetLabel("Do not check")
    _arrange(window, UNSAVED_TITLE, words, 0, buttons)
    answer = window.ShowModal() == wx.ID_OK
    window.Destroy()
    app.Destroy()
    return answer


def run_with_window(check: ProjectCheck, project: str, saved_at: str) -> CheckResult:
    """Runs the check and shows that it runs. The window has a button that stops it."""
    if wx is None:
        return check.run()
    app = wx.App()
    window = _ProgressWindow(check, project, saved_at)
    window.Show()
    app.MainLoop()
    return window.result


def open_report(report: Path) -> bool:
    """Opens the report in the browser."""
    return webbrowser.open(report.as_uri())


def _arrange(window, title: str, words, grow: int, buttons) -> None:
    heading = wx.StaticText(window, label=title)
    heading.SetFont(heading.GetFont().Bold().Scaled(1.15))
    edge = window.FromDIP(16)
    column = wx.BoxSizer(wx.VERTICAL)
    column.Add(heading, 0, wx.ALL, edge)
    column.Add(words, grow, wx.EXPAND | wx.LEFT | wx.RIGHT, edge)
    column.Add(buttons, 0, wx.EXPAND | wx.ALL, edge)
    window.SetSizerAndFit(column)
    window.CentreOnScreen()


def _show_page(title: str, text: str) -> None:
    page = output_folder() / "message.html"
    page.write_text(
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        '<meta name="color-scheme" content="light dark">'
        f'<title>{NAME}</title><body style="font:1rem/1.5 system-ui;max-width:42rem;margin:3rem auto;padding:0 1rem">'
        f'<h1 style="font-size:1.4rem">{html.escape(title)}</h1>'
        f'<p style="white-space:pre-wrap;overflow-wrap:anywhere">{html.escape(text)}</p></body></html>',
        encoding="utf-8",
    )
    webbrowser.open(page.as_uri())


if wx is not None:

    class _ProgressWindow(wx.Frame):
        def __init__(self, check: ProjectCheck, project: str, saved_at: str) -> None:
            style = wx.CAPTION | wx.CLOSE_BOX | wx.SYSTEM_MENU | wx.MINIMIZE_BOX | wx.STAY_ON_TOP
            super().__init__(None, title=NAME, style=style)
            self.result = CheckResult(stopped=True)
            self._check = check
            panel = wx.Panel(self)
            body = wx.BoxSizer(wx.VERTICAL)
            words = wx.StaticText(panel, label=f"Reads the files as saved, the board {saved_at}. Changes nothing.")
            self._bar = wx.Gauge(panel, size=panel.FromDIP(wx.Size(380, 6)))
            self._bar.Pulse()
            self._stop = wx.Button(panel, wx.ID_CANCEL, "Stop")
            self._stop.Bind(wx.EVT_BUTTON, self._on_stop)
            self.Bind(wx.EVT_CLOSE, self._on_stop)
            heading = wx.StaticText(panel, label=f"Checking {project}", style=wx.ST_ELLIPSIZE_MIDDLE)
            heading.SetFont(heading.GetFont().Bold().Scaled(1.15))
            heading.SetMaxSize(panel.FromDIP(wx.Size(420, -1)))
            edge = panel.FromDIP(16)
            body.Add(heading, 0, wx.ALL, edge)
            body.Add(words, 0, wx.LEFT | wx.RIGHT, edge)
            body.Add(self._bar, 0, wx.EXPAND | wx.ALL, edge)
            body.Add(self._stop, 0, wx.ALIGN_RIGHT | wx.LEFT | wx.RIGHT | wx.BOTTOM, edge)
            panel.SetSizerAndFit(body)
            self.Fit()
            self.CentreOnScreen()
            threading.Thread(target=self._work, daemon=True).start()

        def _work(self) -> None:
            result = self._check.run()
            wx.CallAfter(self._finish, result)

        def _finish(self, result: CheckResult) -> None:
            self.result = result
            self.Destroy()

        def _on_stop(self, _event) -> None:
            self._stop.Disable()
            self._stop.SetLabel("Stopping")
            threading.Thread(target=self._check.stop, daemon=True).start()
