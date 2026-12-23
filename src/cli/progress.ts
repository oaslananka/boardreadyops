import { type Colors, isTerminal } from "./terminal.js";

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const CLEAR_LINE = "\r\x1b[K";

/** One line that changes in place while a run works. Outside a terminal it says nothing. */
export class Progress {
  private timer: NodeJS.Timeout | undefined;
  private text = "";
  private frame = 0;
  private readonly active: boolean;

  constructor(
    private readonly stream: NodeJS.WritableStream,
    private readonly colors: Colors,
    quiet: boolean,
  ) {
    this.active = !quiet && isTerminal(stream);
  }

  show(text: string): void {
    if (!this.active) return;
    this.text = text;
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.draw();
    }, 80);
    this.timer.unref();
    this.draw();
  }

  clear(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = undefined;
    this.stream.write(CLEAR_LINE);
  }

  private draw(): void {
    const mark = FRAMES.at(this.frame % FRAMES.length) ?? "";
    this.frame += 1;
    this.stream.write(`${CLEAR_LINE}${this.colors.cyan(mark)} ${this.text}`);
  }
}
