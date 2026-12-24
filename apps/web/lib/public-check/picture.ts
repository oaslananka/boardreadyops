import { commentPicture } from "../../../../src/report/board/picture.js";

/** A larger picture does not fit in one tool answer of every assistant. */
const MAX_PICTURE_BYTES = 700_000;
const DATA_START = '<script type="application/json" id="data">';

/**
 * The board with a ring around every place that needs work, drawn from the data the report page
 * carries. Nothing when the board was not drawn, or when the picture would be too large.
 */
export function boardPicture(report: Buffer): Buffer | undefined {
  const page = report.toString("utf8");
  const start = page.indexOf(DATA_START);
  if (start < 0) return undefined;
  const from = start + DATA_START.length;
  try {
    const png = commentPicture(JSON.parse(page.slice(from, page.indexOf("</script>", from))));
    return png && png.length <= MAX_PICTURE_BYTES ? png : undefined;
  } catch {
    // The list of problems is the answer; a picture that cannot be drawn must not lose it.
    return undefined;
  }
}
