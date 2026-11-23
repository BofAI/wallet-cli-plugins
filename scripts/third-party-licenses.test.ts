import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { thirdPartyLicenses } from "./third-party-licenses.mjs";

const root = mkdtempSync(join(tmpdir(), "plugins-licences-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function pkg(dir: string, manifest: object, files: Record<string, string> = {}) {
  mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, dir, "package.json"), JSON.stringify(manifest));
  writeFileSync(join(root, dir, "index.js"), `export const v = ${JSON.stringify(dir)};\n`);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, dir, name), text);
}

pkg(
  "node_modules/zeta",
  { name: "zeta", version: "1.0.0", license: "MIT" },
  { LICENSE: "MIT zeta\r\n" },
);
pkg(
  "node_modules/@scope/alpha",
  { name: "@scope/alpha", version: "2.0.0", license: "Apache-2.0" },
  {
    "LICENSE.txt": "Apache alpha",
    NOTICE: "Notice alpha",
  },
);
pkg("node_modules/zeta/node_modules/beta", {
  name: "beta",
  version: "0.1.0",
  license: { type: "ISC" },
});
pkg("node_modules/gamma", { name: "gamma", version: "3.0.0" });
writeFileSync(
  join(root, "entry.mjs"),
  'import { v as a } from "zeta"; import { v as b } from "@scope/alpha"; import { v as c } from "gamma";\n' +
    'import { v as d } from "./node_modules/zeta/node_modules/beta/index.js";\nconsole.log(a, b, c, d);\n',
);

async function text() {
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
  return { text: thirdPartyLicenses(result.metafile, root), metafile: result.metafile };
}

describe("thirdPartyLicenses", () => {
  it("lists every bundled package once, sorted, with its declared licence and licence files", async () => {
    const { text: out, metafile } = await text();
    const ids = [...out.matchAll(/^(\S+@\d\S*)\nLicense: (.*)$/gm)].map((m) => `${m[1]} ${m[2]}`);
    expect(ids).toEqual([
      "@scope/alpha@2.0.0 Apache-2.0",
      "beta@0.1.0 ISC",
      "gamma@3.0.0 none declared",
      "zeta@1.0.0 MIT",
    ]);
    const bundled = Object.keys(metafile.inputs).filter((i) => i.includes("node_modules/"));
    expect(bundled).toHaveLength(4);
    expect(out).toContain("--- LICENSE.txt\n\nApache alpha\n\n--- NOTICE\n\nNotice alpha");
    expect(out).toContain("--- LICENSE\n\nMIT zeta\n");
    expect(out).toContain("beta@0.1.0\nLicense: ISC\n\nThis package ships no licence text.");
    expect(out.startsWith("Third-party packages bundled into index.mjs (4)")).toBe(true);
  });

  it("gives the same text for the same build", async () => {
    expect((await text()).text).toBe((await text()).text);
  });
});
