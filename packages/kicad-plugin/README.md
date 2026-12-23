# BoardReadyOps for KiCad

The button **Check board** for the PCB editor of KiCad 9 and later. How to install and use it is in
[the guide](../../docs/how-to/kicad-plugin.md).

- `plugins/check_board.py` starts when the button is pressed. It asks KiCad for the open board.
- `plugins/project_check.py` finds and runs BoardReadyOps. It needs neither KiCad nor a window.
- `plugins/windows.py` has everything that the user sees.
- `art/` has the drawings behind the icons. KiCad shows no button when an icon file is missing.
- `build.py` makes the ZIP file for the Plugin and Content Manager.

Run the tests with `python -m unittest discover packages/kicad-plugin/tests`. The unit tests of the repository run them
too.
