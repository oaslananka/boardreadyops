import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, type Page, test } from "@playwright/test";
import { runAxe } from "../../qa/audit/checks.js";

/**
 * The HTML report of the command line tool, opened from disk like its readers do. The board is drawn
 * from its file only, so the test needs no KiCad.
 */

const BOARD = `(kicad_pcb (version 20240108) (generator "test")
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (gr_rect (start 100 50) (end 160 90) (layer "Edge.Cuts") (width 0.1))
  (footprint "R_0402" (layer "F.Cu") (at 120 60) (property "Reference" "R1") (property "Value" "10k"))
  (footprint "R_0402" (layer "B.Cu") (at 110 75) (property "Reference" "R2") (property "Value" "22k")))`;
const WIDTH_MM = 60;

let report = "";

test.beforeAll(async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "boardreadyops-report-page-"));
  const project = path.join(root, "hw");
  await mkdir(project);
  await writeFile(path.join(project, "main.kicad_pro"), "{}");
  await writeFile(path.join(project, "main.kicad_sch"), "(kicad_sch (version 20231120))");
  await writeFile(path.join(project, "main.kicad_pcb"), BOARD);
  await writeFile(path.join(project, "bom.csv"), "Reference,Value,Footprint,MPN\nR1,10k,R_0402,\nR2,22k,R_0402,\n");
  await writeFile(path.join(root, "boardreadyops.yml"), "version: 1\nreport:\n  html: report.html\n");
  const cli = path.resolve("dist/cli/index.cjs");
  const args = [cli, "run", root, "--rule", "bom.missing-mpn", "--fail-on", "never", "--no-annotations"];
  await promisify(execFile)(process.execPath, [...args, "--kicad-cli", path.join(root, "no-kicad")]);
  report = pathToFileURL(path.join(root, "report.html")).href;
});

/** Opens the report and collects everything that must not happen. */
async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/u.test(request.url())) problems.push(`network request to ${request.url()}`);
  });
  await page.goto(report);
  await expect(page.locator(".pin").first()).toBeVisible();
  return problems;
}

async function centre(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe("Board report from disk @smoke", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
  ] as const) {
    test(`fits a window of ${width} px in light and dark`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const problems = await open(page);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        for (const tab of ["Parts", "Checks", "Problems"]) {
          await page.getByRole("tab", { name: tab }).click();
          if (tab === "Problems") await page.locator(".group > button").first().click();
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          expect(overflow, `${colorScheme} ${tab}`).toBeLessThanOrEqual(0);
          // The list scrolls on its own, so the page width alone does not show a sideways scroll in it.
          const inList = await page.locator(".body").evaluate((list) => list.scrollWidth - list.clientWidth);
          expect(inList, `${colorScheme} ${tab} list`).toBeLessThanOrEqual(0);
          expect(await runAxe(page), `${colorScheme} ${tab}`).toEqual([]);
        }
      }
      expect(problems).toEqual([]);
    });
  }

  test("puts a marker on the back where the part is, seen from behind", async ({ page }) => {
    const problems = await open(page);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.locator(".pin")).toHaveCount(1);
    await expect(page.locator(".pin")).toHaveCSS("transform", /matrix/u);
    const board = await page.locator(".board-body").boundingBox();
    if (!board) throw new Error("the board is not visible");
    const pin = await centre(page, ".pin");
    // R2 is 10 mm from the left edge on the front, which is the right edge on the back.
    expect(Math.abs(pin.x - (board.x + board.width * (1 - 10 / WIDTH_MM)))).toBeLessThan(2);
    expect(Math.abs(pin.y - (board.y + board.height * (25 / 40)))).toBeLessThan(2);
    await page.locator(".pin").click();
    await expect(page.locator(".tag.tx")).toHaveText("10.00");
    await expect(page.locator(".tag.ty")).toHaveText("25.00");
    const ring = await centre(page, ".marks circle.over");
    const chosen = await centre(page, ".pin.on");
    expect(Math.hypot(ring.x - chosen.x, ring.y - chosen.y)).toBeLessThan(2);
    expect(problems).toEqual([]);
  });

  test("reaches every problem with the keyboard alone", async ({ page }) => {
    await open(page);
    await page.getByRole("tab", { name: "Problems" }).focus();
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press("Tab");
      if (await page.evaluate(() => document.activeElement?.matches(".group > button") ?? false)) break;
    }
    await page.keyboard.press("Enter");
    await expect(page.locator(".walk span")).toHaveText("Place 1 of 2");
    const next = page.getByRole("button", { name: "Next" });
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".walk span")).toHaveText("Place 2 of 2");
    await expect(next).toBeFocused();
    await expect(page.locator('[aria-current="true"]')).toContainText("R2");
    await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator(".group.open")).toHaveCount(0);
  });

  test("shows what is new and what is fixed after a comparison", async ({ page }) => {
    await open(page);
    await expect(page.locator("[data-change]")).toHaveCount(0);
    const file = fileURLToPath(report);
    const html = await readFile(file, "utf8");
    // Both places belong to one group: R1 is fixed and R2 is new.
    let places = 0;
    const compared = html
      .replaceAll('"text":', () => `"change":"${["fixed", "new"][places++] ?? "unchanged"}","text":`)
      .replace('id="data">{', 'id="data">{"compared":"commit aaaaaaa",');
    expect(places).toBe(2);
    await writeFile(`${file}.compared.html`, compared);
    await page.goto(`${report}.compared.html`);
    await page.getByRole("button", { name: "Fixed 1" }).click();
    await expect(page.locator(".pin.fixed")).toHaveCount(1);
    await page.locator(".group > button").first().click();
    await expect(page.locator(".item")).toHaveCount(1);
    await expect(page.locator(".item")).toContainText("Fixed, Front");
    expect(await runAxe(page)).toEqual([]);
    await page.getByRole("button", { name: "New 1" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "New 1" })).toBeFocused();
    await expect(page.locator(".group.open")).toHaveCount(0);
    await page.locator(".group > button").first().click();
    await expect(page.locator(".item")).toContainText("New, Back");
    await expect(page.locator(".pin.fixed")).toHaveCount(0);
  });

  test("lists every problem on paper", async ({ page }) => {
    await open(page);
    await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".item")).toHaveCount(2);
    await expect(page.locator(".tools")).toBeHidden();
  });
});
