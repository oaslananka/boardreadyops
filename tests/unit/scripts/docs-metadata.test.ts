import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as yaml from "js-yaml";
import { afterEach, describe, expect, it } from "vitest";
import { HIGH_VALUE_PAGES, validateDocsMetadata } from "../../../scripts/check-docs-metadata.mjs";

const SITE_URL = "https://docs.boardreadyops.com/";
const SITE_DESCRIPTION =
  "BoardReadyOps documentation for KiCad hardware-readiness checks, deterministic rules, release evidence, and GitHub Actions or self-hosted runner execution.";

const temporaryRoots: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function htmlPage({
  title,
  description,
  canonical,
  robots = "",
}: {
  title: string;
  description: string | null;
  canonical: string;
  robots?: string;
}) {
  return [
    "<!doctype html>",
    '<html lang="en">',
    "  <head>",
    description === null ? "" : `    <meta name="description" content="${description}">`,
    robots ? `    <meta name="robots" content="${robots}">` : "",
    `    <link rel="canonical" href="${canonical}">`,
    `    <title>${title}</title>`,
    "  </head>",
    "  <body></body>",
    "</html>",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

async function createFixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "boardreadyops-docs-metadata-"));
  temporaryRoots.push(root);
  const docsDir = path.join(root, "docs");
  const siteDir = path.join(root, "site");
  await mkdir(path.join(docsDir, "guides"), { recursive: true });
  await mkdir(path.join(siteDir, "guides", "ci"), { recursive: true });
  await mkdir(path.join(siteDir, "governance"), { recursive: true });

  await writeFile(
    path.join(root, "mkdocs.yml"),
    ["site_name: BoardReadyOps", `site_url: ${SITE_URL}`, `site_description: ${SITE_DESCRIPTION}`, ""].join("\n"),
  );
  await writeFile(
    path.join(docsDir, "index.md"),
    "---\ndescription: Check a KiCad board before ordering and open a self-contained HTML report.\n---\n\n# BoardReadyOps\n",
  );
  await writeFile(
    path.join(docsDir, "guides", "ci.md"),
    "---\ndescription: Run BoardReadyOps checks in continuous integration with the pinned GitHub Action.\n---\n\n# CI\n",
  );
  await writeFile(path.join(docsDir, "governance.md"), "# Governance\n\nPublic policy.\n");

  await writeFile(
    path.join(siteDir, "index.html"),
    htmlPage({
      title: "Home - BoardReadyOps",
      description: "Check a KiCad board before ordering and open a self-contained HTML report.",
      canonical: SITE_URL,
    }),
  );
  await writeFile(
    path.join(siteDir, "guides", "ci", "index.html"),
    htmlPage({
      title: "CI - BoardReadyOps",
      description: "Run BoardReadyOps checks in continuous integration with the pinned GitHub Action.",
      canonical: `${SITE_URL}guides/ci/`,
    }),
  );
  await writeFile(
    path.join(siteDir, "governance", "index.html"),
    htmlPage({
      title: "Governance - BoardReadyOps",
      description: SITE_DESCRIPTION,
      canonical: `${SITE_URL}governance/`,
    }),
  );
  await writeFile(path.join(siteDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
  await writeFile(
    path.join(siteDir, "404.html"),
    "<!doctype html><html><head><title>BoardReadyOps</title></head></html>\n",
  );

  return {
    root,
    siteDir,
    highValuePages: ["index.md", "guides/ci.md"],
    async replaceGovernanceDescription(description: string | null) {
      await writeFile(
        path.join(siteDir, "governance", "index.html"),
        htmlPage({
          title: "Governance - BoardReadyOps",
          description,
          canonical: `${SITE_URL}governance/`,
        }),
      );
    },
  };
}

describe("documentation metadata validation", () => {
  it("accepts canonical indexable pages with a description and distinct curated descriptions", async () => {
    const { root, siteDir, highValuePages } = await createFixture();

    const result = await validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages });

    expect(result.checkedPages).toBe(3);
    expect(result.curatedDescriptions).toEqual([
      "Check a KiCad board before ordering and open a self-contained HTML report.",
      "Run BoardReadyOps checks in continuous integration with the pinned GitHub Action.",
    ]);
  });

  it("rejects a canonical indexable page without a description", async () => {
    const { root, siteDir, highValuePages, replaceGovernanceDescription } = await createFixture();
    await replaceGovernanceDescription(null);

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages })).rejects.toThrow(
      /governance\/index\.html.*description/i,
    );
  });

  it("rejects curated pages that reuse the site fallback or each other", async () => {
    const { root, siteDir } = await createFixture();
    await writeFile(
      path.join(root, "docs", "guides", "ci.md"),
      `---\ndescription: Check a KiCad board before ordering and open a self-contained HTML report.\n---\n\n# CI\n`,
    );
    await writeFile(
      path.join(siteDir, "guides", "ci", "index.html"),
      htmlPage({
        title: "CI - BoardReadyOps",
        description: "Check a KiCad board before ordering and open a self-contained HTML report.",
        canonical: `${SITE_URL}guides/ci/`,
      }),
    );

    await expect(
      validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md", "guides/ci.md"] }),
    ).rejects.toThrow(/duplicate curated description/i);
  });

  it("rejects a curated page whose description differs from its source front matter", async () => {
    const { root, siteDir } = await createFixture();
    await writeFile(
      path.join(siteDir, "index.html"),
      htmlPage({
        title: "Home - BoardReadyOps",
        description: SITE_DESCRIPTION,
        canonical: SITE_URL,
      }),
    );

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md"] })).rejects.toThrow(
      /site fallback/i,
    );
  });

  it("rejects a canonical mismatch or a noindex robots directive", async () => {
    const { root, siteDir, highValuePages, replaceGovernanceDescription } = await createFixture();
    await replaceGovernanceDescription(SITE_DESCRIPTION);
    await writeFile(
      path.join(siteDir, "governance", "index.html"),
      htmlPage({
        title: "Governance - BoardReadyOps",
        description: SITE_DESCRIPTION,
        canonical: "https://example.com/governance/",
        robots: "noindex",
      }),
    );

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages })).rejects.toThrow(
      /canonical|robots/i,
    );
  });

  it("keeps distinct truthful descriptions on the repository's high-value docs pages", async () => {
    const root = process.cwd();
    const descriptions = new Set<string>();
    for (const relativePath of HIGH_VALUE_PAGES) {
      const source = await readFile(path.join(root, "docs", relativePath), "utf8");
      const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source)?.[1];
      expect(frontMatter, `${relativePath} must declare front matter`).toBeTruthy();
      const parsed = frontMatter ? (yaml.load(frontMatter) as { description?: string }) : null;
      const description = typeof parsed?.description === "string" ? parsed.description.trim() : undefined;
      expect(description, `${relativePath} must declare a description`).toBeTruthy();
      expect(description?.length).toBeGreaterThanOrEqual(60);
      expect(description?.length).toBeLessThanOrEqual(180);
      expect(descriptions.has(description ?? ""), `${relativePath} has a duplicate description`).toBe(false);
      descriptions.add(description ?? "");
    }
    expect(HIGH_VALUE_PAGES).toContain("index.md");
    expect(HIGH_VALUE_PAGES).toContain("dependency-automation.md");
    expect(HIGH_VALUE_PAGES).toContain("governance.md");
    expect(HIGH_VALUE_PAGES).toContain("deployment/github-actions-execution.md");
  });

  it("declares a site-wide description fallback in mkdocs.yml", async () => {
    const config = await readFile("mkdocs.yml", "utf8");
    expect(config).toMatch(/^site_description:\s*\S+/m);
  });

  it("enforces metadata checks in the strict docs build used by CI and Pages", async () => {
    const builder = await readFile("scripts/docs-build.mjs", "utf8");
    expect(builder).toContain('from "./check-docs-metadata.mjs"');
    expect(builder).toContain("validateDocsMetadata");

    const ci = await readFile(".github/workflows/ci.yml", "utf8");
    const docs = await readFile(".github/workflows/docs.yml", "utf8");
    expect(ci).toContain("run: node scripts/docs-build.mjs --site-dir site");
    expect(docs).toContain("run: node scripts/docs-build.mjs --site-dir site");
  });
});
