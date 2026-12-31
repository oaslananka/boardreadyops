---
description: "Explore a single-file offline HTML board report that places findings on the board and explains each problem and its fix."
---

# HTML Reports

The HTML report shows your board with every finding at its place. It is one file: the drawing, the styles, the fonts and the script are inside it, and it opens from disk without a network connection. Send it to a colleague or keep it with the release.

Enable it from `boardreadyops.yml`:

```yaml
version: 1
report:
  html: build/boardreadyops.report.html
```

## What the page shows

- **The answer first.** How many problems to fix before you order, or that nothing found blocks an order. If a check could not run, the answer names it.
- **The board** on a millimetre grid between two rulers, from the front and the back, as a photo or as layers. Choose a problem and the board moves to that place and measures it from the front left corner.
- **Problems**, grouped by check. Each group explains why it matters, how to fix it in KiCad, and every place where it occurs. Levels can be closed, and the list can be limited to the side that is shown.
- **New and fixed**, when the report is compared with an earlier result. The [GitHub Action](../action.md#pull-request-comments) does this for a pull request: choose New or Fixed to see only those places on the board.
- **Before**, when a pull request changed the board file: the photo of the board on the base branch, in the same place and at the same scale. Press B to flip between before and after. The [GitHub Action](../action.md#board-report) does this; it needs KiCad on the runner and `contents: read`.
- **Parts**, with a search by reference, value, footprint or part number.
- **Checks**: what ran, what did not run and why, the limit and policy of the run, release readiness, waivers, changes since the previous release, and links to other report files of the same run.

A finding needs a position to get a marker. Findings about parts are placed at the part; findings about schematics and files are in the list only.

## Accepting a finding

A chosen place that blocks or should be looked at has **This is intentional**. Give a reason and a name, and the page shows the lines that accept exactly this place: a [waiver](../configuration.md) with the fingerprint of the finding. Add them to `boardreadyops.yml`. The next run lists the place as accepted, and it no longer blocks. When the finding changes, for example because the item moved, the waiver no longer matches and the finding comes back.

In a project without a settings file the lines make one with `ruleProfile: first-run`, so that accepting one place does not switch on the strict checks. The page changes no file itself.

## What is needed for the drawing

| Available | Drawing |
| --- | --- |
| KiCad 9 or later and the board file | Photo of both sides, layers, outline, markers |
| Board file only | Outline and markers |
| Neither | No drawing; all lists still work |

Drawing the board starts KiCad and takes several seconds. When a run covers several projects, the board with the most positioned findings is drawn; use `--project` to choose another one. The Checks tab says what is missing from the drawing and why.

## Links to other files

The Checks tab links the other reports only when the same run writes them, with paths relative to the HTML file:

```yaml
version: 1
report:
  html: build/boardreadyops.report.html
  json: build/boardreadyops.report.json
  sarif: build/boardreadyops.sarif
```

## Keys

| Key | Action |
| --- | --- |
| J, K | Next and previous place |
| F | Turn the board over |
| L | Photo or layers |
| B | Before and after the change |
| +, -, 0 | Zoom in, zoom out, whole board |
| / | Find a part |
| Esc | Clear the selection |

Everything can be done with the keyboard, and the lists reach every place without the drawing. The page follows the light or dark setting and the reduced motion setting of the system. Printing gives the board and all problems on white.

## Limits

The report repeats what the checks found. It does not replace the manufacturer's own check. The page is in English and does not follow `BOARDREADY_LOCALE`.
