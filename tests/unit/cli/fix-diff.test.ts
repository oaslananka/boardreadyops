import { describe, expect, it } from "vitest";
import { formatLocation, formatUnifiedDiff } from "../../../src/cli/fix-diff.js";

interface DiffChange {
  path: string;
  before?: string;
  after: string;
}

interface ParsedDiff {
  headers: string[];
  body: string[];
  beforeLines: string[];
  afterLines: string[];
  contextCount: number;
}

/**
 * Lines of a text the way the diff contract defines them: CRLF and LF are both
 * line terminators, and one final terminator ends the last line instead of
 * starting a new empty one. So "" has no lines, "\n" has one empty line, and
 * "a\n\n" has a trailing empty line.
 */
function expectedLines(text: string): string[] {
  const normalized = text.replaceAll("\r\n", "\n");
  if (normalized === "") {
    return [];
  }
  const lines = normalized.split("\n");
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

function parseDiff(diff: string, context: string): ParsedDiff {
  const lines = diff.split("\n");
  expect(lines.length, context).toBeGreaterThanOrEqual(3);
  const headers = lines.slice(0, 3);
  const body = lines.slice(3);
  const beforeLines: string[] = [];
  const afterLines: string[] = [];
  let contextCount = 0;
  for (const line of body) {
    const prefix = line.charAt(0);
    const content = line.slice(1);
    if (prefix === " ") {
      contextCount += 1;
      beforeLines.push(content);
      afterLines.push(content);
    } else if (prefix === "-") {
      beforeLines.push(content);
    } else if (prefix === "+") {
      afterLines.push(content);
    } else {
      expect.unreachable(`${context}: diff body line ${JSON.stringify(line)} has no valid prefix`);
    }
  }
  return { headers, body, beforeLines, afterLines, contextCount };
}

function lcsLength(before: string[], after: string[]): number {
  let previous = Array.from({ length: after.length + 1 }, () => 0);
  for (const beforeLine of before) {
    const current = Array.from({ length: after.length + 1 }, () => 0);
    for (let afterIndex = 1; afterIndex <= after.length; afterIndex += 1) {
      current[afterIndex] =
        beforeLine === after[afterIndex - 1]
          ? (previous[afterIndex - 1] ?? 0) + 1
          : Math.max(previous[afterIndex] ?? 0, current[afterIndex - 1] ?? 0);
    }
    previous = current;
  }
  return previous.at(-1) ?? 0;
}

function rangeFor(lineCount: number): string {
  return lineCount === 0 ? "0,0" : `1,${lineCount}`;
}

/**
 * The core contract: the diff body must rebuild both texts exactly (" " and
 * "-" for before, " " and "+" for after), the three header lines must name the
 * right paths and line counts, and a Myers diff pairs up as many lines as
 * possible, so context lines must match the LCS length of the two texts.
 */
function expectDiffToReconstruct(change: DiffChange, context: string): ParsedDiff {
  const diff = formatUnifiedDiff(change);
  const parsed = parseDiff(diff, context);
  const expectedBefore = change.before === undefined ? [] : expectedLines(change.before);
  const expectedAfter = expectedLines(change.after);

  expect(parsed.beforeLines, `${context}\nbefore reconstruction from:\n${diff}`).toEqual(expectedBefore);
  expect(parsed.afterLines, `${context}\nafter reconstruction from:\n${diff}`).toEqual(expectedAfter);
  expect(parsed.contextCount, `${context}\ncontext-line count (LCS) from:\n${diff}`).toBe(
    lcsLength(expectedBefore, expectedAfter),
  );

  const beforePath = change.before === undefined ? "/dev/null" : change.path;
  expect(parsed.headers, context).toEqual([
    `--- ${beforePath}`,
    `+++ ${change.path}`,
    `@@ -${rangeFor(expectedBefore.length)} +${rangeFor(expectedAfter.length)} @@`,
  ]);
  return parsed;
}

describe("formatUnifiedDiff", () => {
  const fixedCases: { name: string; change: DiffChange }[] = [
    {
      name: "new file",
      change: { path: "CHANGELOG.md", after: "# Changelog\n\n## 1.0.0\n" },
    },
    {
      name: "new empty file",
      change: { path: "empty.md", after: "" },
    },
    {
      name: "new file containing one empty line",
      change: { path: "empty.md", after: "\n" },
    },
    {
      name: "existing empty file gaining content",
      change: { path: "notes.txt", before: "", after: "alpha\nbeta\n" },
    },
    {
      name: "full deletion",
      change: { path: "old.txt", before: "alpha\nbeta\n", after: "" },
    },
    {
      name: "both texts empty",
      change: { path: "empty.txt", before: "", after: "" },
    },
    {
      name: "identical texts with a trailing newline",
      change: { path: "same.txt", before: "alpha\nbeta\n", after: "alpha\nbeta\n" },
    },
    {
      name: "identical texts without a trailing newline",
      change: { path: "same.txt", before: "alpha\nbeta", after: "alpha\nbeta" },
    },
    {
      name: "texts differing only in the final newline",
      change: { path: "same.txt", before: "alpha\nbeta\n", after: "alpha\nbeta" },
    },
    {
      name: "single line replaced",
      change: { path: "f.txt", before: "alpha\n", after: "beta\n" },
    },
    {
      name: "single line without trailing newline replaced",
      change: { path: "f.txt", before: "alpha", after: "beta" },
    },
    {
      name: "complete replacement with no common lines",
      change: { path: "f.txt", before: "alpha\nbeta\n", after: "gamma\ndelta\nepsilon\n" },
    },
    {
      name: "insertion at the beginning",
      change: { path: "f.txt", before: "beta\ngamma\n", after: "alpha\nbeta\ngamma\n" },
    },
    {
      name: "insertion at the end",
      change: { path: "f.txt", before: "alpha\nbeta\n", after: "alpha\nbeta\ngamma\n" },
    },
    {
      name: "insertion of an empty line in the middle",
      change: { path: "f.txt", before: "alpha\nbeta\n", after: "alpha\n\nbeta\n" },
    },
    {
      name: "deletion at the beginning",
      change: { path: "f.txt", before: "alpha\nbeta\ngamma\n", after: "beta\ngamma\n" },
    },
    {
      name: "deletion at the end",
      change: { path: "f.txt", before: "alpha\nbeta\ngamma\n", after: "alpha\nbeta\n" },
    },
    {
      name: "repeated lines losing one copy",
      change: { path: "f.txt", before: "x\nx\nx\n", after: "x\nx\n" },
    },
    {
      name: "repeated lines gaining one copy",
      change: { path: "f.txt", before: "x\nx\n", after: "x\nx\nx\n" },
    },
    {
      name: "repeated line removed between distinct neighbours",
      change: { path: "f.txt", before: "a\nx\nx\nb\n", after: "a\nx\nb\n" },
    },
    {
      name: "alternating repeated pattern",
      change: { path: "f.txt", before: "a\nb\na\nb\n", after: "b\na\nb\na\n" },
    },
    {
      name: "trailing empty line added",
      change: { path: "f.txt", before: "alpha\n", after: "alpha\n\n" },
    },
    {
      name: "trailing empty line removed",
      change: { path: "f.txt", before: "alpha\n\n", after: "alpha\n" },
    },
    {
      name: "one of several trailing empty lines removed",
      change: { path: "f.txt", before: "alpha\n\n\n", after: "alpha\n\n" },
    },
    {
      name: "texts made only of empty lines",
      change: { path: "f.txt", before: "\n\n\n", after: "\n" },
    },
    {
      name: "lines starting with diff markers unchanged",
      change: {
        path: "f.txt",
        before: "+added\n-removed\n@@ hunk header\n",
        after: "+added\n-removed\n@@ hunk header\n",
      },
    },
    {
      name: "lines starting with diff markers changed",
      change: {
        path: "f.txt",
        before: "+added\n-removed\n@@ hunk header\n",
        after: "+added\n-removed changed\n@@ hunk header\n@@ second hunk\n",
      },
    },
    {
      name: "lines looking like diff headers as content",
      change: {
        path: "f.txt",
        before: "--- not a header\n+++ also content\n@@ -1,1 +1,1 @@\n",
        after: "--- not a header\n+++ also content\n@@ -1,2 +1,2 @@\n",
      },
    },
    {
      name: "lines starting with a space or tab",
      change: { path: "f.txt", before: " indented\n\ttabbed\n", after: " indented\n    tabbed\n" },
    },
    {
      name: "whitespace-only lines",
      change: { path: "f.txt", before: " \n  \n", after: " \n   \n" },
    },
    {
      name: "CRLF before against LF after with equal content",
      change: { path: "f.txt", before: "alpha\r\nbeta\r\n", after: "alpha\nbeta\n" },
    },
    {
      name: "CRLF on both sides with one changed line",
      change: { path: "f.txt", before: "alpha\r\nbeta\r\n", after: "alpha\r\nBETA\r\n" },
    },
    {
      name: "mixed CRLF and LF terminators",
      change: { path: "f.txt", before: "alpha\r\nbeta\ngamma\r\n", after: "alpha\nbeta\ngamma\n" },
    },
    {
      name: "swapped lines",
      change: { path: "f.txt", before: "alpha\nbeta\n", after: "beta\nalpha\n" },
    },
    {
      name: "moved block",
      change: { path: "f.txt", before: "a\nb\nc\nd\n", after: "c\nd\na\nb\n" },
    },
    {
      name: "insertion aligned around unchanged lines",
      change: {
        path: "CHANGELOG.md",
        before: "# Changelog\n\n## 1.0.0\n\n- Existing entry.\n",
        after: "# Changelog\n\n## 1.1.0\n\n- Added entry.\n\n## 1.0.0\n\n- Existing entry.\n",
      },
    },
  ];

  it.each(fixedCases)("$name reconstructs both texts", ({ name, change }) => {
    expectDiffToReconstruct(change, name);
  });

  const exactCases: { name: string; change: DiffChange; expected: string[] }[] = [
    {
      name: "new file uses the /dev/null header",
      change: { path: "CHANGELOG.md", after: "# Changelog\n\n## 1.0.0\n" },
      expected: ["--- /dev/null", "+++ CHANGELOG.md", "@@ -0,0 +1,3 @@", "+# Changelog", "+", "+## 1.0.0"],
    },
    {
      name: "new empty file has only headers",
      change: { path: "empty.md", after: "" },
      expected: ["--- /dev/null", "+++ empty.md", "@@ -0,0 +0,0 @@"],
    },
    {
      name: "existing empty file keeps its path in the header",
      change: { path: "f.txt", before: "", after: "alpha\n" },
      expected: ["--- f.txt", "+++ f.txt", "@@ -0,0 +1,1 @@", "+alpha"],
    },
    {
      name: "full deletion",
      change: { path: "old.txt", before: "alpha\nbeta\n", after: "" },
      expected: ["--- old.txt", "+++ old.txt", "@@ -1,2 +0,0 @@", "-alpha", "-beta"],
    },
    {
      name: "identical texts are all context lines",
      change: { path: "same.txt", before: "alpha\nbeta\n", after: "alpha\nbeta\n" },
      expected: ["--- same.txt", "+++ same.txt", "@@ -1,2 +1,2 @@", " alpha", " beta"],
    },
    {
      name: "single changed line",
      change: { path: "f.txt", before: "alpha\nbeta\ngamma\n", after: "alpha\nBETA\ngamma\n" },
      expected: ["--- f.txt", "+++ f.txt", "@@ -1,3 +1,3 @@", " alpha", "-beta", "+BETA", " gamma"],
    },
    {
      name: "insertion at the beginning",
      change: { path: "f.txt", before: "beta\ngamma\n", after: "alpha\nbeta\ngamma\n" },
      expected: ["--- f.txt", "+++ f.txt", "@@ -1,2 +1,3 @@", "+alpha", " beta", " gamma"],
    },
    {
      name: "trailing empty line added",
      change: { path: "f.txt", before: "alpha\n", after: "alpha\n\n" },
      expected: ["--- f.txt", "+++ f.txt", "@@ -1,1 +1,2 @@", " alpha", "+"],
    },
    {
      name: "inserted lines starting with diff markers",
      change: { path: "f.txt", before: "a\n", after: "+plus\n-minus\n@@ hunk\na\n" },
      expected: ["--- f.txt", "+++ f.txt", "@@ -1,1 +1,4 @@", "++plus", "+-minus", "+@@ hunk", " a"],
    },
  ];

  it.each(exactCases)("$name produces the exact diff", ({ change, expected }) => {
    expect(formatUnifiedDiff(change)).toBe(expected.join("\n"));
  });

  it("keeps unchanged lines as context around an insertion", () => {
    const diff = formatUnifiedDiff({
      path: "CHANGELOG.md",
      before: "# Changelog\n\n## 1.0.0\n\n- Existing entry.\n",
      after: "# Changelog\n\n## 1.1.0\n\n- Added entry.\n\n## 1.0.0\n\n- Existing entry.\n",
    });

    expect(diff).toContain("@@ -1,5 +1,9 @@");
    expect(diff).toContain(" ## 1.0.0\n \n - Existing entry.");
    expect(diff).not.toContain("-## 1.0.0\n+- Added entry.");
  });

  it.each([
    { name: "repeated lines dropping one copy", before: "x\nx\nx\n", after: "x\nx\n", removed: 1 },
    { name: "repeated lines gaining one copy", before: "x\nx\n", after: "x\nx\nx\n", removed: 0 },
  ])("$name changes only the differing copy", ({ name, before, after, removed }) => {
    const parsed = expectDiffToReconstruct({ path: "f.txt", before, after }, name);
    const deletions = parsed.body.filter((line) => line.startsWith("-")).length;
    const insertions = parsed.body.filter((line) => line.startsWith("+")).length;
    expect(deletions).toBe(removed);
    expect(insertions).toBe(expectedLines(after).length - expectedLines(before).length + removed);
  });

  it("reconstructs both texts for deterministic seeded random pairs", () => {
    const random = mulberry32(0xc0ffee);
    const vocabulary = ["alpha", "beta", "gamma", "", "+plus", "-minus", "@@ hunk", " indented", "alpha", "beta"];

    for (let iteration = 0; iteration < 200; iteration += 1) {
      const before = randomText(random, vocabulary);
      const after = randomText(random, vocabulary);
      const change: DiffChange = random() < 0.1 ? { path: "f.txt", after } : { path: "f.txt", before, after };
      expectDiffToReconstruct(
        change,
        `random pair ${iteration}: before=${JSON.stringify(before)} after=${JSON.stringify(after)} newFile=${change.before === undefined}`,
      );
    }
  });

  it("reconstructs both texts for seeded pairs derived by editing the before text", () => {
    const random = mulberry32(0x5eed);
    const vocabulary = ["alpha", "beta", "gamma", "", "+plus", "-minus", "@@ hunk", " indented", "alpha", "beta"];

    for (let iteration = 0; iteration < 200; iteration += 1) {
      const beforeLines = randomLines(random, vocabulary, 14);
      const afterLines = [...beforeLines];
      const edits = Math.floor(random() * 6);
      for (let edit = 0; edit < edits; edit += 1) {
        const operation = Math.floor(random() * 3);
        if (operation === 0 && afterLines.length > 0) {
          afterLines.splice(Math.floor(random() * afterLines.length), 1);
        } else if (operation === 1) {
          afterLines.splice(Math.floor(random() * (afterLines.length + 1)), 0, pick(random, vocabulary));
        } else if (afterLines.length > 0) {
          afterLines[Math.floor(random() * afterLines.length)] = pick(random, vocabulary);
        }
      }
      const before = toText(random, beforeLines);
      const after = toText(random, afterLines);
      expectDiffToReconstruct(
        { path: "f.txt", before, after },
        `mutated pair ${iteration}: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
      );
    }
  });
});

describe("formatLocation", () => {
  it.each([
    { name: "file only", file: "bom.csv", line: undefined, column: undefined, expected: "bom.csv" },
    { name: "file and line", file: "bom.csv", line: 2, column: undefined, expected: "bom.csv:2" },
    { name: "column without a line is dropped", file: "bom.csv", line: undefined, column: 5, expected: "bom.csv" },
    { name: "file, line and column", file: "bom.csv", line: 2, column: 5, expected: "bom.csv:2:5" },
    { name: "line zero is a supplied line", file: "bom.csv", line: 0, column: undefined, expected: "bom.csv:0" },
    { name: "column zero is a supplied column", file: "bom.csv", line: 2, column: 0, expected: "bom.csv:2:0" },
    { name: "line and column both zero", file: "bom.csv", line: 0, column: 0, expected: "bom.csv:0:0" },
    {
      name: "line zero with a column",
      file: "bom.csv",
      line: 0,
      column: 5,
      expected: "bom.csv:0:5",
    },
    {
      name: "column zero without a line is still dropped",
      file: "bom.csv",
      line: undefined,
      column: 0,
      expected: "bom.csv",
    },
    {
      name: "nested path with larger numbers",
      file: "hardware/board.kicad_pcb",
      line: 1234,
      column: 567,
      expected: "hardware/board.kicad_pcb:1234:567",
    },
  ])("$name", ({ file, line, column, expected }) => {
    expect(formatLocation(file, line, column)).toBe(expected);
  });
});

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(random: () => number, vocabulary: string[]): string {
  return vocabulary[Math.floor(random() * vocabulary.length)] ?? "";
}

function randomLines(random: () => number, vocabulary: string[], maxLength: number): string[] {
  const length = Math.floor(random() * (maxLength + 1));
  return Array.from({ length }, () => pick(random, vocabulary));
}

function randomText(random: () => number, vocabulary: string[]): string {
  return toText(random, randomLines(random, vocabulary, 11));
}

function toText(random: () => number, lines: string[]): string {
  let text = lines.join("\n");
  if (lines.length === 0 && random() < 0.15) {
    text = "\n";
  } else if (lines.length > 0 && random() < 0.4) {
    text += "\n";
  }
  return random() < 0.25 ? text.replaceAll("\n", "\r\n") : text;
}
