import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { thirdPartyLicenses } from "./third-party-licenses.mjs";

const base = mkdtempSync(join(tmpdir(), "plugins-licences-"));
const root = join(base, "repo");
afterAll(() => rmSync(base, { recursive: true, force: true }));

function write(path: string, text: string) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
}

function pkg(dir: string, manifest: object, files: Record<string, string> = {}) {
  write(join(dir, "package.json"), JSON.stringify(manifest));
  write(join(dir, "index.js"), `export const v = ${JSON.stringify(manifest)};\n`);
  for (const [name, content] of Object.entries(files)) write(join(dir, name), content);
}

// The repository itself: a root package with shared source, and the plugin package being built.
write(join(root, "package.json"), JSON.stringify({ name: "plugins-root", private: true }));
write(join(root, "shared", "util.js"), "export const shared = 1;\n");
pkg(join(root, "packages", "demo"), {
  name: "@org/demo-plugin",
  version: "1.0.0",
  walletCli: { plugin: {} },
});

const modules = join(root, "node_modules");
pkg(
  join(modules, "zeta"),
  { name: "zeta", version: "1.0.0", license: "MIT" },
  { LICENSE: "MIT zeta\r\n" },
);
pkg(
  join(modules, "@scope", "alpha"),
  { name: "@scope/alpha", version: "2.0.0", license: "Apache-2.0" },
  {
    "LICENSE.txt": "Apache alpha",
    NOTICE: "Notice alpha",
  },
);
pkg(join(modules, "zeta", "node_modules", "beta"), {
  name: "beta",
  version: "0.1.0",
  license: { type: "ISC" },
});
pkg(join(modules, "gamma"), { name: "gamma", version: "3.0.0" });
pkg(
  join(modules, "setext"),
  { name: "setext", version: "1.0.0", license: "MIT" },
  {
    "README.md":
      "setext\n======\n\nUsage\n-----\n\n```\n# License inside a fence\n```\n\nLicense\n-------\n\n(The MIT License)\n\nCopyright (c) 2013 Nathan Rajlich\n\nPermission is hereby granted.\n\nThanks\n------\n\nNot licence text.\n",
  },
);
pkg(
  join(modules, "atx"),
  { name: "atx", version: "1.0.0", license: "MIT" },
  {
    "README.md":
      "# atx\n\n#### LICENSE\n\nCopyright Fedor Indutny, 2014.\n\n##### Terms\n\nPermission is hereby granted.\n\n## Next\n\nNot licence text.\n",
  },
);
pkg(
  join(modules, "fenced"),
  { name: "fenced", version: "1.0.0", license: "MIT" },
  {
    "README.md":
      "# Dependency\n## Usage\n````markdown\n```text\n## License\nEXAMPLE ONLY\n```\n````\n## License\nCopyright REAL HOLDER\nPermission REAL TERMS\n## Other\nUNRELATED\n",
  },
);
pkg(
  join(modules, "indented"),
  { name: "indented", version: "1.0.0", license: "MIT" },
  {
    "README.md":
      "# indented\n\n   ## License\n\nCopyright INDENTED HOLDER\n\nPermission INDENTED TERMS\n\n   ## Other\n\nUNRELATED\n",
  },
);
pkg(
  join(modules, "plain"),
  { name: "plain", version: "1.0.0", license: "MIT" },
  { "README.md": "# plain\n\nNo terms here.\n" },
);
pkg(
  join(modules, "licdir"),
  { name: "licdir", version: "1.0.0", license: "MIT" },
  {
    "LICENCE.md": "MIT licdir",
    "LICENSES/OTHER.txt": "kept in a directory",
  },
);
// A dependency that lies outside node_modules, linked into it, and a workspace package linked from packages/.
pkg(
  join(base, "external"),
  { name: "@scope/external", version: "4.0.0", license: "MIT" },
  { LICENSE: "MIT external" },
);
symlinkSync(join(base, "external"), join(modules, "@scope", "external"), "dir");
pkg(
  join(root, "packages", "linked"),
  { name: "linked", version: "5.0.0", license: "MIT" },
  { LICENSE: "MIT linked" },
);
symlinkSync(join(root, "packages", "linked"), join(modules, "linked"), "dir");

const IMPORTS: Record<string, string> = {
  zeta: "zeta",
  "@scope/alpha": "@scope/alpha",
  gamma: "gamma",
  beta: "./node_modules/zeta/node_modules/beta/index.js",
  setext: "setext",
  atx: "atx",
  fenced: "fenced",
  indented: "indented",
  plain: "plain",
  licdir: "licdir",
  "@scope/external": "@scope/external",
  linked: "linked",
  demo: "./packages/demo/index.js",
  shared: "./shared/util.js",
};
write(
  join(root, "entry.mjs"),
  Object.values(IMPORTS)
    .map((from, i) => `import * as m${i} from ${JSON.stringify(from)};\nconsole.log(m${i});\n`)
    .join(""),
);

async function generate() {
  const result = await build({
    absWorkingDir: root,
    entryPoints: ["entry.mjs"],
    bundle: true,
    write: false,
    metafile: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  return {
    out: thirdPartyLicenses(result.metafile, root),
    inputs: Object.keys(result.metafile.inputs),
  };
}

function entry(out: string, id: string) {
  const block = out.split(`${"=".repeat(80)}\n`).find((b) => b.startsWith(`${id}\n`));
  expect(block, id).toBeDefined();
  return block!;
}

describe("thirdPartyLicenses", () => {
  it("lists every bundled dependency once, sorted, with its declared licence, and not the repository's own source", async () => {
    const { out } = await generate();
    const ids = [...out.matchAll(/^(\S+@\d\S*)\nLicense: (.*)$/gm)].map((m) => `${m[1]} ${m[2]}`);
    expect(ids).toEqual([
      "@scope/alpha@2.0.0 Apache-2.0",
      "@scope/external@4.0.0 MIT",
      "atx@1.0.0 MIT",
      "beta@0.1.0 ISC",
      "fenced@1.0.0 MIT",
      "gamma@3.0.0 none declared",
      "indented@1.0.0 MIT",
      "licdir@1.0.0 MIT",
      "linked@5.0.0 MIT",
      "plain@1.0.0 MIT",
      "setext@1.0.0 MIT",
      "zeta@1.0.0 MIT",
    ]);
    expect(out).not.toContain("@org/demo-plugin");
    expect(out).not.toContain("plugins-root");
    expect(out.startsWith("Third-party packages bundled into index.mjs (12)")).toBe(true);
    expect(entry(out, "@scope/alpha@2.0.0")).toContain(
      "--- LICENSE.txt\n\nApache alpha\n\n--- NOTICE\n\nNotice alpha",
    );
    expect(entry(out, "zeta@1.0.0")).toContain("--- LICENSE\n\nMIT zeta\n");
    expect(entry(out, "beta@0.1.0")).toContain("This package ships no licence text.");
    expect(entry(out, "plain@1.0.0")).toContain("This package ships no licence text.");
  });

  it("lists a dependency linked from outside node_modules and a workspace package by their own manifests", async () => {
    const { out, inputs } = await generate();
    expect(inputs.some((i) => !i.includes("node_modules/") && i.includes("external"))).toBe(true);
    expect(inputs).toContain("packages/linked/index.js");
    expect(entry(out, "@scope/external@4.0.0")).toContain("--- LICENSE\n\nMIT external");
    expect(entry(out, "linked@5.0.0")).toContain("--- LICENSE\n\nMIT linked");
  });

  it("takes the licence section of the README when a package has no licence file", async () => {
    const { out } = await generate();
    const setext = entry(out, "setext@1.0.0");
    expect(setext).toContain(
      "--- README.md (licence section)\n\nLicense\n-------\n\n(The MIT License)",
    );
    expect(setext).toContain("Copyright (c) 2013 Nathan Rajlich\n\nPermission is hereby granted.");
    expect(setext).not.toContain("Not licence text");
    expect(setext).not.toContain("inside a fence");
    const atx = entry(out, "atx@1.0.0");
    expect(atx).toContain(
      "#### LICENSE\n\nCopyright Fedor Indutny, 2014.\n\n##### Terms\n\nPermission is hereby granted.",
    );
    expect(atx).not.toContain("Not licence text");
  });

  it("takes the real licence section after a longer fence that holds a shorter one", async () => {
    const fenced = entry((await generate()).out, "fenced@1.0.0");
    expect(fenced).toContain("## License\nCopyright REAL HOLDER\nPermission REAL TERMS");
    expect(fenced).not.toContain("EXAMPLE ONLY");
    expect(fenced).not.toContain("UNRELATED");
  });

  it("takes a licence section whose heading is indented by three spaces", async () => {
    const indented = entry((await generate()).out, "indented@1.0.0");
    expect(indented).toContain(
      "   ## License\n\nCopyright INDENTED HOLDER\n\nPermission INDENTED TERMS",
    );
    expect(indented).not.toContain("UNRELATED");
  });

  it("reads a licence file beside a licence directory and skips the directory", async () => {
    const block = entry((await generate()).out, "licdir@1.0.0");
    expect(block).toContain("--- LICENCE.md\n\nMIT licdir");
    expect(block).not.toContain("LICENSES");
  });

  it("gives the same text for the same build", async () => {
    expect((await generate()).out).toBe((await generate()).out);
  });
});
