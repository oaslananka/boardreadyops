# BoardReadyOps KiCad plugin

This package contains a KiCad PCB editor action plugin that runs BoardReadyOps on the project of the open board and opens the HTML report.

## What it does

- Adds one PCB editor action button: **Check board**.
- Reads the active board from KiCad through the IPC API (`kicad-python` / `kipy`).
- Runs `boardreadyops run <project-dir> --html <temp>/boardreadyops-report.html --json <temp>/boardreadyops-report.json --quiet --color never`.
- Opens the generated HTML report with the operating system default handler.
- Does not save or modify the board.

## Requirements

- KiCad 9 or newer with IPC API plugin support.
- BoardReadyOps available on `PATH`, or Node.js with `npx` available.
- The plugin uses the official `kicad-python` package. KiCad installs Python plugin dependencies from `requirements.txt`.

The plugin does not install BoardReadyOps or Node.js. If neither `boardreadyops` nor `npx` is available, it shows installation instructions and stops.

## Unsaved changes

The plugin checks the last saved board file. If it detects that the open board window has unsaved changes, it warns that the check uses the last saved file and offers to stop.

## Errors

If BoardReadyOps exits with an error (exit codes 2-5), the plugin shows the last output lines and the full log path. Exit code 1 means findings were reported; that is a normal result and the HTML report is opened.

## Build the PCM ZIP

```sh
python3 packages/kicad-plugin/scripts/build_pcm_zip.py
```

The script writes a ZIP and a matching `.sha256` file to `packages/kicad-plugin/dist/` by default.

## Manual install for testing

Copy `packages/kicad-plugin/plugins/` into a subdirectory of your KiCad plugins directory, for example:

```text
~/.local/share/kicad/10.0/plugins/com.github.oaslananka.boardreadyops/
```

Then restart KiCad or reload plugins.

## Package contents

- `plugins/plugin.json` - KiCad IPC plugin manifest.
- `plugins/boardreadyops_check.py` - action entrypoint.
- `plugins/boardreadyops_backend.py` - testable command and UI logic.
- `metadata.json` - Plugin and Content Manager package metadata.
- `resources/icon.png` - PCM package icon (64x64).
- `plugins/icons/` - action icons for light and dark toolbar themes.
- `scripts/build_pcm_zip.py` - PCM ZIP builder.
