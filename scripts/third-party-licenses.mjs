// The licences of the npm packages bundled into one plugin entry, from the esbuild metafile of that build.
// The bundle keeps no licence comments, so this text is what carries the notices MIT, BSD, ISC and
// Apache-2.0 require; a package missing from it is redistributed without its licence.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const LICENCE_FILE = /^(licen[cs]e|copying|notice)/i;
const RULE = "=".repeat(80);

function declared(manifest) {
  if (typeof manifest.license === "string") return manifest.license;
  if (typeof manifest.license?.type === "string") return manifest.license.type;
  if (Array.isArray(manifest.licenses)) return manifest.licenses.map((l) => l.type).join(" OR ");
  return undefined;
}

export function thirdPartyLicenses(metafile, root = process.cwd()) {
  const dirs = new Set();
  for (const input of Object.keys(metafile.inputs)) {
    const match = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/@][^/]*)\//);
    if (match) dirs.add(match[1]);
  }
  const entries = [...dirs].map((dir) => {
    const manifest = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
    const files = readdirSync(join(root, dir))
      .filter((f) => LICENCE_FILE.test(f))
      .sort();
    return { id: `${manifest.name}@${manifest.version}`, licence: declared(manifest), dir, files };
  });
  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const unique = entries.filter((e, i) => i === 0 || e.id !== entries[i - 1].id);
  const blocks = unique.map(({ id, licence, dir, files }) => {
    const head = `${id}\nLicense: ${licence ?? "none declared"}`;
    if (files.length === 0) return `${head}\n\nThis package ships no licence text.`;
    const texts = files.map((f) => {
      const text = readFileSync(join(root, dir, f), "utf8")
        .replace(/\r\n?/g, "\n")
        .trimEnd();
      return `--- ${f}\n\n${text}`;
    });
    return `${head}\n\n${texts.join("\n\n")}`;
  });
  return `Third-party packages bundled into index.mjs (${unique.length}), with their licences.\n\n${blocks
    .map((b) => `${RULE}\n${b}\n`)
    .join("\n")}`;
}
