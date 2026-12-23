import path from "node:path";
import { describe, expect, it } from "vitest";
import { browserAvailable, openCommand, openFile } from "../../../src/cli/open-file.js";

describe("opening a report", () => {
  const file = path.resolve("a folder", "board & 100%.html");

  it("never goes through a shell", () => {
    expect(openCommand(file, "win32", { SystemRoot: "D:\\Windows" })).toEqual({
      command: path.win32.join("D:\\Windows", "System32", "rundll32.exe"),
      args: ["url.dll,FileProtocolHandler", file],
    });
    expect(openCommand(file, "darwin", {})).toEqual({ command: "/usr/bin/open", args: [file] });
    expect(openCommand(file, "linux", {})).toEqual({ command: "xdg-open", args: [file] });
  });

  it("is possible only where a person sits in front of a browser", () => {
    expect(browserAvailable({}, "win32")).toBe(true);
    expect(browserAvailable({ CI: "false" }, "darwin")).toBe(true);
    expect(browserAvailable({ CI: "1" }, "win32")).toBe(false);
    expect(browserAvailable({ GITHUB_ACTIONS: "true" }, "win32")).toBe(false);
    expect(browserAvailable({ SSH_TTY: "/dev/pts/0" }, "darwin")).toBe(false);
    expect(browserAvailable({}, "linux")).toBe(false);
    expect(browserAvailable({ WAYLAND_DISPLAY: "wayland-0" }, "linux")).toBe(true);
  });

  it("reports whether the program could be started", async () => {
    await expect(openFile(file, { command: process.execPath, args: ["--version"] })).resolves.toBe(true);
    await expect(openFile(file, { command: path.resolve("no-such-program"), args: [] })).resolves.toBe(false);
  });
});
