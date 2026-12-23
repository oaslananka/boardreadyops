import pc from "picocolors";

export type Colors = ReturnType<typeof pc.createColors>;
export type ColorMode = "auto" | "always" | "never";

/** Whether a person reads this stream, and not a file or another program. */
export function isTerminal(stream: NodeJS.WritableStream): boolean {
  return "isTTY" in stream && stream.isTTY === true;
}

export function terminalColors(
  stream: NodeJS.WritableStream,
  mode: ColorMode = "auto",
  env: NodeJS.ProcessEnv = process.env,
): Colors {
  const supported = isTerminal(stream) && !env.NO_COLOR && env.TERM !== "dumb";
  return pc.createColors(mode === "always" || (mode === "auto" && supported));
}

const DEFAULT_COLUMNS = 80;
const MAX_COLUMNS = 120;

export function terminalColumns(stream: NodeJS.WritableStream): number {
  const columns = "columns" in stream && typeof stream.columns === "number" ? stream.columns : 0;
  return columns > 0 ? Math.min(columns, MAX_COLUMNS) : DEFAULT_COLUMNS;
}
