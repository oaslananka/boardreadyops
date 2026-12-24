/** What the assistant's view shows for one answer of `check_board`. */
export type BoardView = Readonly<{
  headline: string;
  picture?: string;
  problems: ReadonlyArray<{ title: string; count: number; blocks: boolean }>;
  note: string;
  link?: string;
}>;

type Part = { type: string; text?: unknown; mimeType?: unknown; data?: unknown; [field: string]: unknown };

type Answer = Readonly<{
  isError?: boolean | undefined;
  content?: ReadonlyArray<Part> | undefined;
  structuredContent?: unknown;
}>;

type Summary = {
  verdict?: unknown;
  rules?: Array<{ title?: unknown; severity?: unknown; count?: unknown }>;
  moreRules?: unknown;
  notChecked?: unknown[];
  seeItOnTheBoard?: unknown;
};

const HEADLINES: Readonly<Record<string, string>> = {
  fix_before_ordering: "Fix these before you order",
  look_before_ordering: "Look at these before you order",
  nothing_found: "Nothing found that blocks an order",
};

function noteOf(summary: Summary): string {
  const notes = [];
  const more = Number(summary.moreRules ?? 0);
  if (more > 0) notes.push(`${more} more rules are in the full report.`);
  const unchecked = summary.notChecked?.length ?? 0;
  if (unchecked > 0) notes.push(`${unchecked} checks could not run.`);
  notes.push("Not a manufacturing approval.");
  return notes.join(" ");
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function boardView(answer: Answer): BoardView {
  const said = answer.content?.find((part) => part.type === "text")?.text;
  const text = typeof said === "string" ? said : undefined;
  if (answer.isError || !answer.structuredContent) {
    return { headline: text ?? "The board could not be checked.", problems: [], note: "" };
  }
  const summary = answer.structuredContent as Summary;
  const image = answer.content?.find((part) => part.type === "image" && part.mimeType === "image/png")?.data;
  // Only an https address is offered as a link, whatever the answer says.
  const link = textOf(summary.seeItOnTheBoard);
  return {
    headline: HEADLINES[String(summary.verdict)] ?? "Board check",
    ...(typeof image === "string" ? { picture: `data:image/png;base64,${image}` } : {}),
    problems: (summary.rules ?? []).map((rule) => ({
      title: textOf(rule.title),
      count: Number(rule.count ?? 0),
      blocks: rule.severity === "critical" || rule.severity === "high",
    })),
    note: noteOf(summary),
    ...(link.startsWith("https://") ? { link } : {}),
  };
}
