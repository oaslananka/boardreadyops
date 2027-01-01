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
  "release/waivers.md",
  "dependency-automation.md",
  "governance.md",
  "deployment/github-actions-execution.md",
  "deployment/self-hosted-runner.md",
  "security/disclosure.md",
]);

const MIN_DESCRIPTION_LENGTH = 60;
const MAX_DESCRIPTION_LENGTH = 200;
const PLACEHOLDER_PATTERN = /\b(?:TODO|TBD|lorem ipsum)\b|\{\{|\}\}/i;
const NAMED_ENTITIES = new Map([
  ["amp", "&"],
  ["quot", '"'],
  ["apos", "'"],
  ["lt", "<"],
  ["gt", ">"],
]);
const ENTITY_PATTERN = /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|(amp|apos|quot|lt|gt));/g;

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

  const pageFiles = await collectPageFiles(site);
  const canonicalPages = pageFiles.filter((file) => file !== "404.html");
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
  for (const relativePage of canonicalPages) {
    const pageSource = await readContainedText(siteRoot, relativePage, {
      rootLabel: "site root",
      label: "site page",
    });
    validateCanonicalPage(relativePage, parsePageMetadata(pageSource), siteUrl, problems);
  }
  return canonicalPages.length;
}

function validateCanonicalPage(relativePage, metadata, siteUrl, problems) {
  validateRenderedDescription(relativePage, metadata.descriptions, problems);

  const expectedCanonical = expectedCanonicalUrl(siteUrl, relativePage);
  if (metadata.canonicals.length !== 1 || metadata.canonicals[0] !== expectedCanonical) {
    problems.push(`${relativePage}: canonical link must be ${expectedCanonical}`);
  }

  if (metadata.robots && /\b(?:noindex|nofollow|none)\b/i.test(metadata.robots)) {
    problems.push(`${relativePage}: canonical indexable page must not add noindex/nofollow robots directive`);
  }
}

function validateRenderedDescription(relativePage, descriptions, problems) {
  if (descriptions.length !== 1) {
    problems.push(`${relativePage}: expected exactly one meta description, found ${descriptions.length}`);
    return;
  }
  const description = descriptions[0];
  if (description.length < MIN_DESCRIPTION_LENGTH || description.length > MAX_DESCRIPTION_LENGTH) {
    problems.push(`${relativePage}: meta description length ${description.length} is outside 60..200 characters`);
  }
  if (PLACEHOLDER_PATTERN.test(description)) {
    problems.push(`${relativePage}: meta description contains an unresolved placeholder`);
  }
}

async function validateRobotsTxt(siteRoot, problems) {
  const robotsTxt = await readContainedText(siteRoot, "robots.txt", {
    rootLabel: "site root",
    label: "robots.txt",
  });
  if (!/^Allow:\s*\/$/m.test(robotsTxt)) {
    problems.push("robots.txt: must keep Allow: / for canonical documentation pages");
    return false;
  }
  return true;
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

  const relativePage = pagePathForMarkdown(relativeMarkdown);
  const pageSource = await readContainedText(siteRoot, relativePage, { rootLabel: "site root", label: "site page" });
  const rendered = parsePageMetadata(pageSource).descriptions;
  if (rendered.length === 1 && rendered[0] === description) return;
  problems.push(
    rendered[0] === siteDescription
      ? `${relativeMarkdown}: curated page uses the site fallback instead of its page description`
      : `${relativePage}: meta description must match the source front matter description`,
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
function parsePageMetadata(pageSource) {
  return {
    descriptions: extractDescriptions(pageSource).map((value) => decodeHtmlEntities(value).trim()),
    canonicals: extractCanonicals(pageSource),
    robots: /<meta\s+name=["']robots["']\s+content=["']([^"']*)["']/i.exec(pageSource)?.[1] ?? "",
  };
}

function extractDescriptions(pageSource) {
  return [...pageSource.matchAll(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']\s*\/?>/gi)].map(
    (match) => match[1],
  );
}

function extractCanonicals(pageSource) {
  return [...pageSource.matchAll(/<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']\s*\/?>/gi)].map(
    (match) => match[1],
  );
}

async function collectPageFiles(siteRoot) {
  const files = [];
  await walk(siteRoot, "", files);
  return files.sort(compareCodeUnits);
}

async function walk(absoluteDir, relativeDir, collected) {
  let entries;
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- directory is built from the resolved site root and symlink entries are rejected below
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
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

async function resolveRoot(directory, label) {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- this call resolves the caller-supplied root that every later containment check anchors to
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
  return stat;
}

async function statWithContext(absolutePath, label) {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- path is a component of a containment-checked path whose symlinks this stat exists to reject
    return await lstat(absolutePath);
  } catch (error) {
    throw new Error(`failed to stat ${label} ${absolutePath}: ${error.message}`, { cause: error });
  }
}

// Read a file by a root-relative path only: the path must stay inside the resolved root,
// no component of it may be a symlink, and the real path must still be inside the root.
async function readContainedText(root, relativePath, { rootLabel, label }) {
  const target = containedPath(root, relativePath, rootLabel);
  const resolvedTarget = await assertNoSymlinkComponents(root, target, relativePath);
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- resolvedTarget is the real path proven inside the resolved root by the checks above
    return await readFile(resolvedTarget, "utf8");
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
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- target is built from the resolved root by containedPath and every component was just checked above
  const resolvedTarget = await realpath(target).catch((error) => {
    throw new Error(`failed to resolve ${relativePath}: ${error.message}`, { cause: error });
  });
  const relative = path.relative(root, resolvedTarget);
  if (relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) {
    throw new Error(`${relativePath} escapes its root through a symlink`);
  }
  return resolvedTarget;
}

function pagePathForMarkdown(relativeMarkdown) {
  const directory = path.posix.dirname(relativeMarkdown);
  const basename = path.posix.basename(relativeMarkdown, ".md");
  if (basename === "index") return directory === "." ? "index.html" : `${directory}/index.html`;
  return `${relativeMarkdown.slice(0, -3)}/index.html`;
}

function expectedCanonicalUrl(siteUrl, relativePage) {
  if (relativePage === "index.html") return siteUrl;
  if (relativePage.endsWith("/index.html")) {
    return new URL(relativePage.slice(0, -"index.html".length), siteUrl).href;
  }
  return new URL(relativePage.replace(/\.html$/, "/"), siteUrl).href;
}

// Decode named and numeric entities in a single pass, so each entity is decoded exactly
// once: "&amp;lt;" yields "&lt;", never "<".
function decodeHtmlEntities(value) {
  return value.replace(ENTITY_PATTERN, (match, decimal, hex, named) => {
    if (named) return NAMED_ENTITIES.get(named) ?? match;
    const codePoint = Number.parseInt(decimal ?? hex, decimal === undefined ? 16 : 10);
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return match;
    }
  });
}
