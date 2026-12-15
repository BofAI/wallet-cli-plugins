// The licences of the packages bundled into one plugin entry, from the esbuild metafile of that build.
// The bundle keeps no licence comments, so this text is what carries the notices MIT, BSD, ISC and
// Apache-2.0 require; a package missing from it is redistributed without its licence.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const NOTICE_FILE = /^(licen[cs]e|copying|notice)/i;
const LICENCE_TEXT_FILE = /^(licen[cs]e|copying)/i;
const README_FILE = /^readme(\.|$)/i;
const RULE = "=".repeat(80);

function declared(manifest) {
  if (typeof manifest.license === "string") return manifest.license;
  if (typeof manifest.license?.type === "string") return manifest.license.type;
  if (Array.isArray(manifest.licenses)) return manifest.licenses.map((l) => l.type).join(" OR ");
  return undefined;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

function isFile(path) {
  return statSync(path, { throwIfNoEntry: false })?.isFile() === true;
}

// The nearest directory above a module, by its real path, whose package.json has a name: a symlinked or
// workspace dependency resolves to its own package wherever it lies.
function packageDir(file) {
  let dir = dirname(realpathSync(file));
  for (;;) {
    const manifest = readJson(join(dir, "package.json"));
    if (typeof manifest?.name === "string") return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

// The plugin repository's own source: its root package (with shared/) and its plugin packages.
function isOwn(dir, root) {
  if (dir === root) return true;
  return (
    dirname(dir) === join(root, "packages") &&
    readJson(join(dir, "package.json"))?.walletCli !== undefined
  );
}

const text = (path) => readFileSync(path, "utf8").replace(/\r\n?/g, "\n").trimEnd();

// The README section whose heading names the licence, up to the next heading of the same or a higher level.
function readmeLicence(readme) {
  const lines = readme.split("\n");
  const headings = [];
  let fence;
  for (let i = 0; i < lines.length; i++) {
    const marker = lines[i].match(/^\s*(`{3,}|~{3,})(.*)$/);
    // Only a fence of the opener's character, at least as long, with nothing after it, closes the block.
    if (fence !== undefined) {
      const closes =
        marker &&
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length &&
        /^ *$/.test(marker[2]);
      if (closes) fence = undefined;
      continue;
    }
    if (marker) {
      fence = marker[1];
      continue;
    }
    // Four or more leading spaces make a code block, not a heading.
    const atx = lines[i].match(/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (atx) headings.push({ line: i, level: atx[1].length, title: atx[2] });
    else if (lines[i].trim() !== "" && /^ {0,3}(=+|-+)\s*$/.test(lines[i + 1] ?? ""))
      headings.push({
        line: i,
        level: lines[i + 1].trimStart().startsWith("=") ? 1 : 2,
        title: lines[i].trim(),
      });
  }
  const start = headings.findIndex((h) => /licen[sc]e/i.test(h.title));
  if (start === -1) return undefined;
  const end = headings.slice(start + 1).find((h) => h.level <= headings[start].level);
  return lines
    .slice(headings[start].line, end?.line ?? lines.length)
    .join("\n")
    .trimEnd();
}

function entryText(dir) {
  const names = readdirSync(dir).sort();
  const files = names.filter((f) => NOTICE_FILE.test(f) && isFile(join(dir, f)));
  const parts = files.map((f) => `--- ${f}\n\n${text(join(dir, f))}`);
  if (!files.some((f) => LICENCE_TEXT_FILE.test(f))) {
    const readme = names.find((f) => README_FILE.test(f) && isFile(join(dir, f)));
    const section = readme === undefined ? undefined : readmeLicence(text(join(dir, readme)));
    if (section !== undefined) parts.unshift(`--- ${readme} (licence section)\n\n${section}`);
  }
  return parts.length === 0 ? "This package ships no licence text." : parts.join("\n\n");
}

export function thirdPartyLicenses(metafile, root = process.cwd()) {
  const realRoot = realpathSync(root);
  const dirs = new Set();
  for (const input of Object.keys(metafile.inputs)) {
    const file = resolve(root, input);
    if (!existsSync(file)) continue;
    const dir = packageDir(file);
    if (dir !== undefined && !isOwn(dir, realRoot)) dirs.add(dir);
  }
  const entries = [...dirs].map((dir) => {
    const manifest = readJson(join(dir, "package.json"));
    return { id: `${manifest.name}@${manifest.version}`, licence: declared(manifest), dir };
  });
  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const unique = entries.filter((e, i) => i === 0 || e.id !== entries[i - 1].id);
  const blocks = unique.map(
    ({ id, licence, dir }) => `${id}\nLicense: ${licence ?? "none declared"}\n\n${entryText(dir)}`,
  );
  return `Third-party packages bundled into index.mjs (${unique.length}), with their licences.\n\n${blocks
    .map((b) => `${RULE}\n${b}\n`)
    .join("\n")}`;
}
