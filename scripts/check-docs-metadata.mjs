import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import * as yaml from "js-yaml";

// Pages that carry a purpose-written, distinct description in their Markdown front matter.
// All other canonical indexable documentation pages use the site_description fallback from
// mkdocs.yml; adding a page here means giving it a unique description too.
export const HIGH_VALUE_PAGES = Object.freeze([
  "index.md",
  "quickstart.md",
  "install.md",
  "configuration.md",
  "cli.md",
  "golden-demo.md",
  "action.md",
  "github-action.md",
  "agent-planning.md",
  "reports/html.md",
  "release/evidence-bundles.md",
  "dependency-automation.md",
  "governance.md",
  "deployment/github-actions-execution.md",
  "deployment/self-hosted-runner.md",
  "security/disclosure.md",
]);

const MIN_DESCRIPTION_LENGTH = 60;
const MAX_DESCRIPTION_LENGTH = 200;
const PLACEHOLDER_PATTERN = /\b(?:TODO|TBD|lorem ipsum)\b|\{\{|\}\}/i;

export async function validateDocsMetadata({
  siteDir,
  repositoryRoot = process.cwd(),
  highValuePages = HIGH_VALUE_PAGES,
}) {
  const config = await loadMetadataConfig(repositoryRoot);
  const problems = [];
  const htmlFiles = await collectHtmlFiles(siteDir);
  const canonicalPages = htmlFiles.filter((file) => file !== "404.html");

  for (const relativeHtml of canonicalPages) {
    const html = await readFile(path.join(siteDir, ...relativeHtml.split("/")), "utf8");
    const descriptions = extractDescriptions(html);
    if (descriptions.length !== 1) {
      problems.push(`${relativeHtml}: expected exactly one meta description, found ${descriptions.length}`);
    } else {
      const description = decodeHtmlEntities(descriptions[0]).trim();
      if (description.length < MIN_DESCRIPTION_LENGTH || description.length > MAX_DESCRIPTION_LENGTH) {
        problems.push(`${relativeHtml}: meta description length ${description.length} is outside 60..200 characters`);
      }
      if (PLACEHOLDER_PATTERN.test(description)) {
        problems.push(`${relativeHtml}: meta description contains an unresolved placeholder`);
      }
    }

    const canonicals = extractCanonicals(html);
    const expectedCanonical = expectedCanonicalUrl(config.siteUrl, relativeHtml);
    if (canonicals.length !== 1 || canonicals[0] !== expectedCanonical) {
      problems.push(`${relativeHtml}: canonical link must be ${expectedCanonical}`);
    }

    const robots = /<meta\s+name=["']robots["']\s+content=["']([^"']*)["']/i.exec(html)?.[1];
    if (robots && /\b(?:noindex|nofollow|none)\b/i.test(robots)) {
      problems.push(`${relativeHtml}: canonical indexable page must not add noindex/nofollow robots directive`);
    }
  }

  const robotsTxt = await readFile(path.join(siteDir, "robots.txt"), "utf8");
  if (!/^Allow:\s*\/$/m.test(robotsTxt)) {
    problems.push("robots.txt: must keep Allow: / for canonical documentation pages");
  }

  const curatedDescriptions = new Map();
  for (const relativeMarkdown of highValuePages) {
    const sourcePath = path.join(repositoryRoot, "docs", ...relativeMarkdown.split("/"));
    const source = await readFile(sourcePath, "utf8");
    const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source)?.[1];
    const parsed = frontMatter ? yaml.load(frontMatter) : null;
    const description = typeof parsed?.description === "string" ? parsed.description.trim() : "";
    if (description.length < MIN_DESCRIPTION_LENGTH || description.length > MAX_DESCRIPTION_LENGTH) {
      problems.push(`${relativeMarkdown}: front matter description is missing or outside 60..200 characters`);
      continue;
    }
    if (PLACEHOLDER_PATTERN.test(description)) {
      problems.push(`${relativeMarkdown}: front matter description contains an unresolved placeholder`);
    }
    if (description === config.siteDescription) {
      problems.push(`${relativeMarkdown}: curated description must differ from the site fallback`);
    }
    if (curatedDescriptions.has(description)) {
      problems.push(`${relativeMarkdown}: duplicate curated description with ${curatedDescriptions.get(description)}`);
      continue;
    }
    curatedDescriptions.set(description, relativeMarkdown);

    const relativeHtml = htmlPathForMarkdown(relativeMarkdown);
    const html = await readFile(path.join(siteDir, ...relativeHtml.split("/")), "utf8");
    const rendered = extractDescriptions(html).map((value) => decodeHtmlEntities(value).trim());
    if (rendered.length !== 1 || rendered[0] !== description) {
      problems.push(
        rendered[0] === config.siteDescription
          ? `${relativeMarkdown}: curated page uses the site fallback instead of its page description`
          : `${relativeHtml}: meta description must match the source front matter description`,
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(`documentation metadata check failed:\n- ${problems.join("\n- ")}`);
  }

  return {
    checkedPages: canonicalPages.length,
    curatedDescriptions: [...curatedDescriptions.keys()],
  };
}

async function loadMetadataConfig(repositoryRoot) {
  const raw = await readFile(path.join(repositoryRoot, "mkdocs.yml"), "utf8");
  const config = yaml.load(raw);
  if (!config || typeof config !== "object") throw new Error("mkdocs.yml must contain a mapping");
  if (typeof config.site_url !== "string" || typeof config.site_description !== "string") {
    throw new Error("mkdocs.yml must define site_url and site_description");
  }
  return {
    siteUrl: config.site_url.endsWith("/") ? config.site_url : `${config.site_url}/`,
    siteDescription: config.site_description.trim(),
  };
}

async function collectHtmlFiles(siteDir) {
  const files = [];
  await walk(siteDir, "", files);
  return files.sort();
}

async function walk(absoluteDir, relativeDir, collected) {
  for (const entry of (await readdir(absoluteDir, { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const absolute = path.join(absoluteDir, entry.name);
    const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) await walk(absolute, relative, collected);
    else if (entry.isFile() && entry.name.endsWith(".html")) collected.push(relative);
  }
}

function extractDescriptions(html) {
  return [...html.matchAll(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']\s*\/?>/gi)].map(
    (match) => match[1],
  );
}

function extractCanonicals(html) {
  return [...html.matchAll(/<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']\s*\/?>/gi)].map((match) => match[1]);
}

function htmlPathForMarkdown(relativeMarkdown) {
  const directory = path.posix.dirname(relativeMarkdown);
  const basename = path.posix.basename(relativeMarkdown, ".md");
  if (basename === "index") return directory === "." ? "index.html" : `${directory}/index.html`;
  return `${relativeMarkdown.slice(0, -3)}/index.html`;
}

function expectedCanonicalUrl(siteUrl, relativeHtml) {
  if (relativeHtml === "index.html") return siteUrl;
  if (relativeHtml.endsWith("/index.html")) {
    return new URL(relativeHtml.slice(0, -"index.html".length), siteUrl).href;
  }
  return new URL(relativeHtml.replace(/\.html$/, "/"), siteUrl).href;
}

function decodeHtmlEntities(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}
