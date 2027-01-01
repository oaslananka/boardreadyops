import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  HIGH_VALUE_PAGES,
  parseFrontMatterDescription,
  validateDocsMetadata,
} from "../../../scripts/check-docs-metadata.mjs";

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

async function writeSourcePage(root: string, relativeMarkdown: string, description: string) {
  const target = path.join(root, "docs", relativeMarkdown);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `---\ndescription: ${description}\n---\n\n# Page\n`);
}

async function writeRenderedPage(
  siteDir: string,
  relativePage: string,
  options: { description: string | null; canonical: string; robots?: string },
) {
  const target = path.join(siteDir, relativePage);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, htmlPage({ title: "Page - BoardReadyOps", ...options }));
}

async function setHomePage(
  root: string,
  siteDir: string,
  sourceDescription: string,
  renderedDescription: string = sourceDescription,
) {
  await writeSourcePage(root, "index.md", sourceDescription);
  await writeRenderedPage(siteDir, "index.html", { description: renderedDescription, canonical: SITE_URL });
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
  await setHomePage(root, siteDir, "Check a KiCad board before ordering and open a self-contained HTML report.");
  await writeSourcePage(
    root,
    "guides/ci.md",
    "Run BoardReadyOps checks in continuous integration with the pinned GitHub Action.",
  );
  await writeFile(path.join(docsDir, "governance.md"), "# Governance\n\nPublic policy.\n");

  await writeRenderedPage(siteDir, "guides/ci/index.html", {
    description: "Run BoardReadyOps checks in continuous integration with the pinned GitHub Action.",
    canonical: `${SITE_URL}guides/ci/`,
  });
  await writeRenderedPage(siteDir, "governance/index.html", {
    description: SITE_DESCRIPTION,
    canonical: `${SITE_URL}governance/`,
  });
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
      await writeRenderedPage(siteDir, "governance/index.html", {
        description,
        canonical: `${SITE_URL}governance/`,
      });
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

  it("rejects curated pages that reuse each other", async () => {
    const { root, siteDir } = await createFixture();
    const shared = "Check a KiCad board before ordering and open a self-contained HTML report.";
    await writeSourcePage(root, "guides/ci.md", shared);
    await writeRenderedPage(siteDir, "guides/ci/index.html", {
      description: shared,
      canonical: `${SITE_URL}guides/ci/`,
    });

    await expect(
      validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md", "guides/ci.md"] }),
    ).rejects.toThrow(/duplicate curated description/i);
  });

  it("rejects a curated page whose source description equals the site fallback", async () => {
    const { root, siteDir } = await createFixture();
    await setHomePage(root, siteDir, SITE_DESCRIPTION);

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md"] })).rejects.toThrow(
      /differ from the site fallback/i,
    );
  });

  it("decodes each HTML entity exactly once, so literal entity text stays literal", async () => {
    const { root, siteDir } = await createFixture();
    // The source description literally contains "&lt;drc&gt;" and "&#x27;quoted&#x27;".
    // MkDocs escapes the ampersands, so the rendered attribute holds "&amp;lt;" etc.
    // A single-pass decoder yields the literal source text; a chained one turns
    // "&amp;lt;" into "<" and wrongly rejects (or wrongly accepts) the page.
    const literal = "Labels such as &lt;drc&gt; and &#x27;quoted&#x27; appear in BoardReadyOps rule output text.";
    await setHomePage(
      root,
      siteDir,
      literal,
      "Labels such as &amp;lt;drc&amp;gt; and &amp;#x27;quoted&amp;#x27; appear in BoardReadyOps rule output text.",
    );

    await expect(
      validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md"] }),
    ).resolves.toMatchObject({ checkedPages: 3 });
  });

  it("accepts a page whose HTML encodes quotes, apostrophes and angle brackets as entities", async () => {
    const { root, siteDir } = await createFixture();
    const plain = `Check <drc> findings under BoardReadyOps' "html" report before ordering a board from fabrication.`;
    await setHomePage(
      root,
      siteDir,
      plain,
      "Check &lt;drc&gt; findings under BoardReadyOps&#x27; &#34;html&#34; report before ordering a board from fabrication.",
    );

    await expect(
      validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md"] }),
    ).resolves.toMatchObject({ checkedPages: 3 });
  });

  it("rejects a curated page path that escapes the docs root", async () => {
    const { root, siteDir } = await createFixture();
    const outsideDescription = "Outside content that must never be accepted as a curated docs page description here.";
    await writeFile(path.join(root, "outside.md"), `---\ndescription: ${outsideDescription}\n---\n\n# Outside\n`);
    // Mirror the rendered page outside the site root, as a path traversal would reach it.
    await mkdir(path.join(root, "outside"), { recursive: true });
    await writeFile(
      path.join(root, "outside", "index.html"),
      htmlPage({
        title: "Outside - BoardReadyOps",
        description: outsideDescription,
        canonical: `${SITE_URL}outside/`,
      }),
    );

    await expect(
      validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["../outside.md"] }),
    ).rejects.toThrow(/escapes the docs root/i);
  });

  it("rejects an absolute curated page path", async () => {
    const { root, siteDir } = await createFixture();
    const outside = path.join(root, "outside.md");
    await writeFile(
      outside,
      "---\ndescription: Outside content that must never be accepted as a curated docs page description.\n---\n\n# Outside\n",
    );

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: [outside] })).rejects.toThrow(
      /escapes the docs root|must be a relative path/i,
    );
  });

  it("rejects a curated page that is a symlink to a file outside the docs root", async () => {
    const { root, siteDir } = await createFixture();
    const outside = path.join(root, "outside.md");
    await writeFile(
      outside,
      "---\ndescription: Outside content that must never be accepted as a curated docs page description.\n---\n\n# Outside\n",
    );
    await symlink(outside, path.join(root, "docs", "linked.md"));

    await expect(
      validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["linked.md"] }),
    ).rejects.toThrow(/symlink/i);
  });

  it("reports canonical pages in deterministic code-unit order", async () => {
    const { root, siteDir } = await createFixture();
    // Code-unit order puts "B.html" (B = U+0042) before "a.html" (a = U+0061);
    // locale collation would order them the other way round.
    for (const name of ["a.html", "B.html"]) {
      await writeFile(
        path.join(siteDir, name),
        htmlPage({ title: name, description: null, canonical: `${SITE_URL}${name.replace(/\.html$/, "")}/` }),
      );
    }

    const error = await validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: [] }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(Error);
    const message = error instanceof Error ? error.message : "";
    expect(message.indexOf("B.html:")).toBeGreaterThanOrEqual(0);
    expect(message.indexOf("a.html:")).toBeGreaterThan(message.indexOf("B.html:"));
  });

  it("rejects a curated page whose description differs from its source front matter", async () => {
    const { root, siteDir } = await createFixture();
    await writeRenderedPage(siteDir, "index.html", { description: SITE_DESCRIPTION, canonical: SITE_URL });

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages: ["index.md"] })).rejects.toThrow(
      /site fallback/i,
    );
  });

  it("rejects a canonical mismatch or a noindex robots directive", async () => {
    const { root, siteDir, highValuePages, replaceGovernanceDescription } = await createFixture();
    await replaceGovernanceDescription(SITE_DESCRIPTION);
    await writeRenderedPage(siteDir, "governance/index.html", {
      description: SITE_DESCRIPTION,
      canonical: "https://example.com/governance/",
      robots: "noindex",
    });

    await expect(validateDocsMetadata({ repositoryRoot: root, siteDir, highValuePages })).rejects.toThrow(
      /canonical|robots/i,
    );
  });

  it("keeps distinct truthful descriptions on the repository's high-value docs pages", async () => {
    const root = process.cwd();
    const descriptions = new Set<string>();
    for (const relativePath of HIGH_VALUE_PAGES) {
      const source = await readFile(path.join(root, "docs", relativePath), "utf8");
      const description = parseFrontMatterDescription(source) || undefined;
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
    expect(HIGH_VALUE_PAGES).toContain("release/waivers.md");
  });

  it("gives the waivers page a distinct description and defines a stale waiver", async () => {
    const source = await readFile(path.join(process.cwd(), "docs/release/waivers.md"), "utf8");
    const description = parseFrontMatterDescription(source);

    expect(source).toMatch(/^title:\s*"?Waivers and Approvals"?$/m);
    expect(description.length).toBeGreaterThanOrEqual(60);
    expect(description.length).toBeLessThanOrEqual(180);
    expect(description).not.toBe(SITE_DESCRIPTION);
    expect(description).toContain("stale");
    expect(source).toContain("What is a stale waiver?");
    expect(source).toContain("Only fingerprint-scoped waivers can be stale");
    expect(source).toContain("forbid-stale-waivers");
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
