# How to Check a Board from KiCad

The KiCad plugin adds the button **Check board** to the PCB editor. It checks the project of the open board and opens
the [board report](../reports/html.md) in the browser: your board with every problem at its place.

The check reads the saved files and changes nothing in the project. No file leaves your computer.

## What you need

- KiCad 9 or later.
- Node.js 24, or an [installed BoardReadyOps](../install.md). The plugin does not install either of them.

The plugin works with BoardReadyOps releases after 1.75.0. Version 1.75.0 cannot write the board report yet, and the
plugin says so.

## Install the plugin

1. Get the plugin package `boardreadyops-kicad-plugin-<version>.zip` from the
   [releases page](https://github.com/oaslananka/boardreadyops/releases), or [build it](#build-the-package). Releases
   after 1.75.0 have it.
2. In KiCad, open **Plugin and Content Manager**, choose **Install from File** and select the ZIP file.
3. In **Preferences > Plugins**, switch on the KiCad API.
4. Start KiCad again and open a board. The button is at the right end of the top toolbar.

The first start takes longer, because KiCad prepares Python packages for the plugin. If the button is still missing
after a minute, start KiCad once more.

The plugin is not in the public package list of KiCad.

## Check a board

Press **Check board**. A small window shows that the check runs and has a button to stop it. KiCad stays usable. The
browser opens the report when it is ready.

| What happens | What the plugin does |
| :--- | :--- |
| The board has changes that are not saved | Asks whether to check the last saved version. It never saves for you. |
| The board was last saved by an older KiCad | Checks the saved files without this question, because KiCad changes the format. |
| BoardReadyOps and Node.js are missing | Says how to install them. |
| The check fails | Shows the last lines of the output and where the whole output is. |

Changes in the schematic editor that are not saved are not noticed. The window therefore always says when the board was
saved.

## Which BoardReadyOps it uses

An installed `boardreadyops` comes first. Without one, the plugin uses `npx` with the version of the plugin, which
downloads this version from npm the first time. The check uses the command line of the KiCad that you have open.

On macOS and Linux, the plugin also looks in the usual folders of Homebrew, npm, Volta and nvm, because KiCad does not
see the settings of your terminal.

The check runs in [safe mode](../cli.md): plugins, notifications and report files from the `boardreadyops.yml` of the
project are off, because a board can come from anybody. All other settings in that file count.

The report, the result as JSON and the output are in a new folder in the temporary folder of your computer.

## Build the package

```bash
python packages/kicad-plugin/build.py
```

This writes the ZIP file and its SHA-256 checksum to `packages/kicad-plugin/dist`.

## What was tested

- Windows 11 with KiCad 10.0.9: the button in the PCB editor, unsaved changes, stop, a missing BoardReadyOps and an old
  one, and a project folder with spaces, non-English letters and `&`.
- Not tested in KiCad: Linux, macOS, KiCad 9 and KiCad 11.
