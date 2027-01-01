import { lstat, readdir, readFile, realpath } from "node:fs/promises";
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
const NAMED_ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
const ENTITY_PATTERN = /&(?:#([0-9]+)|#[xX]([0-9a-fA-F]+)|(amp|apos|quot|lt|gt));/g;

export async function validateDocsMetadata({
  siteDir,
  repositoryRoot = process.cwd(),
  highValuePages = HIGH_VALUE_PAGES,
}) {
  const repository = await resolveRoot(repositoryRoot, "repository");
  const config = await loadMetadataConfig(repository);
  const site = await resolveRoot(siteDir, "site");
  const docs = await resolveDocsRoot(repository);
  const problems = [];

  const htmlFiles = await collectHtmlFiles(site);
  const canonicalPages = htmlFiles.filter((file) => file !== "404.html");
  await validateCanonicalPages(site, canonicalPages, config.siteUrl, problems);
  await validateRobotsTxt(site, problems);
  const curatedDescriptions = await validateCuratedPages({
    docsRoot: docs,
    siteRoot: site,
    highValuePages,
    siteDescription: config.siteDescription,
    problems,
  });

  if (problems.length > 0) {
    throw new Error(`documentation metadata check failed:\n- ${problems.join("\n- ")}`);
  }

  return {
    checkedPages: canonicalPages.length,
    curatedDescriptions,
  };
}

async function loadMetadataConfig(repositoryRoot) {
  const raw = await readContainedText(repositoryRoot, "mkdocs.yml", {
    rootLabel: "repository root",
    label: "MkDocs configuration",
  });
  const config = yaml.load(raw);
  if (!config || typeof config !== "object") throw new Error("mkdocs.yml must contain a mapping");
  if (typeof config.site_url !== "string" || typeof config.site_description !== "string") {
    throw new TypeError("mkdocs.yml must define site_url and site_description");
  }
  return {
    siteUrl: config.site_url.endsWith("/") ? config.site_url : `${config.site_url}/`,
    siteDescription: config.site_description.trim(),
  };
}

async function validateCanonicalPages(siteRoot, canonicalPages, siteUrl, problems) {
  for (const relativeHtml of canonicalPages) {
    const html = await readContainedText(siteRoot, relativeHtml, { rootLabel: "site root", label: "site page" });
    validateCanonicalPage(relativeHtml, parsePageMetadata(html), siteUrl, problems);
  }
}

function validateCanonicalPage(relativeHtml, metadata, siteUrl, problems) {
  validateRenderedDescription(relativeHtml, metadata.descriptions, problems);

  const expectedCanonical = expectedCanonicalUrl(siteUrl, relativeHtml);
  if (metadata.canonicals.length !== 1 || metadata.canonicals[0] !== expectedCanonical) {
    problems.push(`${relativeHtml}: canonical link must be ${expectedCanonical}`);
  }

  if (metadata.robots && /\b(?:noindex|nofollow|none)\b/i.test(metadata.robots)) {
    problems.push(`${relativeHtml}: canonical indexable page must not add noindex/nofollow robots directive`);
  }
}

function validateRenderedDescription(relativeHtml, descriptions, problems) {
  if (descriptions.length !== 1) {
    problems.push(`${relativeHtml}: expected exactly one meta description, found ${descriptions.length}`);
    return;
  }
  const description = descriptions[0];
  if (description.length < MIN_DESCRIPTION_LENGTH || description.length > MAX_DESCRIPTION_LENGTH) {
    problems.push(`${relativeHtml}: meta description length ${description.length} is outside 60..200 characters`);
  }
  if (PLACEHOLDER_PATTERN.test(description)) {
    problems.push(`${relativeHtml}: meta description contains an unresolved placeholder`);
  }
}

async function validateRobotsTxt(siteRoot, problems) {
  const robotsTxt = await readContainedText(siteRoot, "robots.txt", {
    rootLabel: "site root",
    label: "robots.txt",
  });
  if (!/^Allow:\s*\/$/m.test(robotsTxt)) {
    problems.push("robots.txt: must keep Allow: / for canonical documentation pages");
  }
}

async function validateCuratedPages({ docsRoot, siteRoot, highValuePages, siteDescription, problems }) {
  const curatedDescriptions = new Map();
  for (const relativeMarkdown of highValuePages) {
    await validateCuratedPage({
      docsRoot,
      siteRoot,
      relativeMarkdown,
      siteDescription,
      curatedDescriptions,
      problems,
    });
  }
  return [...curatedDescriptions.keys()];
}

async function validateCuratedPage({
  docsRoot,
  siteRoot,
  relativeMarkdown,
  siteDescription,
  curatedDescriptions,
  problems,
}) {
  const source = await readContainedText(docsRoot, relativeMarkdown, {
    rootLabel: "docs root",
    label: "curated page",
  });
  const description = parseFrontMatterDescription(source);
  if (description.length < MIN_DESCRIPTION_LENGTH || description.length > MAX_DESCRIPTION_LENGTH) {
    problems.push(`${relativeMarkdown}: front matter description is missing or outside 60..200 characters`);
    return;
  }
  if (PLACEHOLDER_PATTERN.test(description)) {
    problems.push(`${relativeMarkdown}: front matter description contains an unresolved placeholder`);
  }
  if (description === siteDescription) {
    problems.push(`${relativeMarkdown}: curated description must differ from the site fallback`);
  }
  if (curatedDescriptions.has(description)) {
    problems.push(`${relativeMarkdown}: duplicate curated description with ${curatedDescriptions.get(description)}`);
    return;
  }
  curatedDescriptions.set(description, relativeMarkdown);

  const relativeHtml = htmlPathForMarkdown(relativeMarkdown);
  const html = await readContainedText(siteRoot, relativeHtml, { rootLabel: "site root", label: "site page" });
  const rendered = parsePageMetadata(html).descriptions;
  if (rendered.length === 1 && rendered[0] === description) return;
  problems.push(
    rendered[0] === siteDescription
      ? `${relativeMarkdown}: curated page uses the site fallback instead of its page description`
      : `${relativeHtml}: meta description must match the source front matter description`,
  );
}

export function parseFrontMatterDescription(source) {
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source)?.[1];
  if (!frontMatter) return "";
  const parsed = yaml.load(frontMatter);
  return typeof parsed?.description === "string" ? parsed.description.trim() : "";
}

// Extract plain metadata values from a page before any validation runs on them, so the
// checks below work on decoded strings rather than on raw HTML.
function parsePageMetadata(html) {
  return {
    descriptions: extractDescriptions(html).map((value) => decodeHtmlEntities(value).trim()),
    canonicals: extractCanonicals(html),
    robots: /<meta\s+name=["']robots["']\s+content=["']([^"']*)["']/i.exec(html)?.[1] ?? "",
  };
}

function extractDescriptions(html) {
  return [...html.matchAll(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']\s*\/?>/gi)].map(
    (match) => match[1],
  );
}

function extractCanonicals(html) {
  return [...html.matchAll(/<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']\s*\/?>/gi)].map((match) => match[1]);
}

async function collectHtmlFiles(siteRoot) {
  const files = [];
  await walk(siteRoot, "", files);
  return files.sort(compareCodeUnits);
}

async function walk(absoluteDir, relativeDir, collected) {
  let entries;
  try {
    entries = await readdir(absoluteDir, { withFileTypes: true });
  } catch (error) {
    throw new Error(`failed to list docs site directory ${absoluteDir}: ${error.message}`, { cause: error });
  }
  entries.sort((a, b) => compareCodeUnits(a.name, b.name));
  for (const entry of entries) {
    const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) {
      throw new Error(`refusing to follow symlink in docs site: ${relative}`);
    }
    if (entry.isDirectory()) {
      await walk(path.join(absoluteDir, entry.name), relative, collected);
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      collected.push(relative);
    }
  }
}

function compareCodeUnits(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

async function resolveRoot(directory, label) {
  try {
    return await realpath(directory);
  } catch (error) {
    throw new Error(`failed to resolve ${label} directory ${directory}: ${error.message}`, { cause: error });
  }
}

async function resolveDocsRoot(repositoryRoot) {
  const docsPath = path.join(repositoryRoot, "docs");
  await assertNotSymlink(docsPath, "docs directory");
  return resolveRoot(docsPath, "docs");
}

async function assertNotSymlink(absolutePath, label) {
  const stat = await statWithContext(absolutePath, label);
  if (stat.isSymbolicLink()) {
    throw new Error(`${label} must not be a symlink: ${absolutePath}`);
  }
}

async function statWithContext(absolutePath, label) {
  try {
    return await lstat(absolutePath);
  } catch (error) {
    throw new Error(`failed to stat ${label} ${absolutePath}: ${error.message}`, { cause: error });
  }
}

// Read a file by a root-relative path only: the path must stay inside the resolved root,
// no component of it may be a symlink, and the real path must still be inside the root.
async function readContainedText(root, relativePath, { rootLabel, label }) {
  const target = containedPath(root, relativePath, rootLabel);
  await assertNoSymlinkComponents(root, target, relativePath);
  try {
    return await readFile(target, "utf8");
  } catch (error) {
    throw new Error(`failed to read ${label} ${relativePath}: ${error.message}`, { cause: error });
  }
}

function containedPath(root, relativePath, rootLabel) {
  if (typeof relativePath !== "string" || relativePath === "" || path.isAbsolute(relativePath)) {
    throw new TypeError(`${relativePath} must be a relative path inside the ${rootLabel}`);
  }
  const target = path.resolve(root, ...relativePath.split("/"));
  const relative = path.relative(root, target);
  if (relative === "" || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`${relativePath} escapes the ${rootLabel}`);
  }
  return target;
}

async function assertNoSymlinkComponents(root, target, relativePath) {
  let current = root;
  for (const part of path.relative(root, target).split(path.sep)) {
    current = path.join(current, part);
    const stat = await statWithContext(current, relativePath);
    if (stat.isSymbolicLink()) {
      throw new Error(`refusing to follow symlink: ${relativePath}`);
    }
  }
  const resolvedTarget = await realpath(target).catch((error) => {
    throw new Error(`failed to resolve ${relativePath}: ${error.message}`, { cause: error });
  });
  const relative = path.relative(root, resolvedTarget);
  if (relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) {
    throw new Error(`${relativePath} escapes its root through a symlink`);
  }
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

// Decode named and numeric entities in a single pass, so each entity is decoded exactly
// once: "&amp;lt;" yields "&lt;", never "<".
function decodeHtmlEntities(value) {
  return value.replace(ENTITY_PATTERN, (match, decimal, hex, named) => {
    if (named) return NAMED_ENTITIES[named];
    const codePoint = Number.parseInt(decimal ?? hex, decimal === undefined ? 16 : 10);
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return match;
    }
  });
}
