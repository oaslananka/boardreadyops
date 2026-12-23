# KiCad plugin (Check board)

The BoardReadyOps KiCad plugin adds a **Check board** action to the PCB editor. It runs BoardReadyOps on the project that contains the open board and opens the HTML report.

The plugin uses the KiCad IPC API (`plugin.json` + the official `kicad-python` package). It does not use the legacy SWIG/Pcbnew action plugin interface.

## Requirements

- KiCad 9 or newer (IPC plugin support).
- BoardReadyOps on `PATH`, or Node.js with `npx` available.
- KiCad Python plugin dependencies installed by KiCad from `requirements.txt` (`kicad-python`).

The plugin does not install BoardReadyOps or Node.js.

## Install for local testing

Copy the plugin folder into your KiCad plugins directory as a subdirectory:

```text
~/.local/share/kicad/10.0/plugins/com.github.oaslananka.boardreadyops/
```

The directory must contain `plugin.json` (the IPC plugin manifest). Restart KiCad after copying.

On Windows, the equivalent directory is under `%USERPROFILE%\Documents\KiCad\<version>\plugins\`.

## What the button does

When you click **Check board**:

1. The plugin reads the active board filename from KiCad (IPC API).
2. If it detects unsaved changes (window title marked as modified), it warns that the check uses the last saved board file and offers to stop.
3. It resolves the command:
   - `boardreadyops` from `PATH`, or
   - `npx --yes boardreadyops@<fixed-version>` when `npx` is available.
4. It runs:

   ```text
   boardreadyops run <board-project-dir> --html <temp>/boardreadyops-report.html --json <temp>/boardreadyops-report.json --quiet --color never
   ```

5. It opens the HTML report with the OS default handler.

The plugin does not save the board. It passes an argument array and does not use a shell.

## Exit codes

- `0`: no blocking findings.
- `1`: findings were reported. This is a normal result; the report is opened.
- `2`-`5`: BoardReadyOps error. The plugin shows the last output lines and the full log path.

See [Exit Codes](../reference/exit-codes.md).

## Missing BoardReadyOps

If neither `boardreadyops` nor `npx` is available, the plugin shows installation instructions and does nothing else:

```text
npm install -g boardreadyops
```

## Build the PCM ZIP

```sh
python3 packages/kicad-plugin/scripts/build_pcm_zip.py
```

The script writes:

- `packages/kicad-plugin/dist/boardreadyops-kicad-plugin-<version>.zip`
- `packages/kicad-plugin/dist/boardreadyops-kicad-plugin-<version>.zip.sha256`

The ZIP contains `metadata.json`, `resources/icon.png`, and the `plugins/` payload (including `plugin.json`, the Python entrypoint, icons, and `requirements.txt`).

## Tested

- Automated unit tests (no KiCad required): command resolution (`boardreadyops` on PATH, `npx` fallback with fixed package version, nothing installed), unsaved-board confirmation path, failed-run message with last output lines and full log path, and paths with spaces/non-ASCII characters including Windows `rundll32` open-command handling.
- KiCad 10.0.9 on Linux (Xvfb desktop, `DISPLAY=:99`, 2026-12-23): the plugin was copied into `~/.local/share/kicad/10.0/plugins/com.github.oaslananka.boardreadyops/` and KiCad/pcbnew discovered it (KiCad created `~/.cache/kicad/10.0/python-environments/com.github.oaslananka.boardreadyops/` with `kipy` installed). The action entrypoint was executed on the same machine against `examples/golden-demo/broken/demo.kicad_pcb` (board path containing spaces and non-ASCII characters) with a local `boardreadyops` shim on `PATH`; it ran BoardReadyOps, wrote `boardreadyops-report.html` and `boardreadyops-report.json` to a temporary folder, opened the report, and returned exit code 1 (findings reported, normal result). A direct GUI toolbar-button click was not automated in this session.
