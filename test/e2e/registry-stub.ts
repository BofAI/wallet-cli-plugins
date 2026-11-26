// An npm registry on loopback: each package's metadata, with its tarball URL and SHA-512 integrity
// value, and the tarball itself.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface RegistryStub {
  readonly url: string;
  close(): Promise<void>;
}

const sha512 = (bytes: Buffer) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

// `packages` maps a package name to its tarball, published as `version` and tagged latest.
export async function startRegistryStub(
  packages: ReadonlyMap<string, { readonly version: string; readonly tarball: Buffer }>,
): Promise<RegistryStub> {
  const names = [...packages.keys()];
  const server = createServer((req, res) => {
    const url = req.url ?? "";
    const file = /^\/files\/(\d+)\.tgz$/.exec(url);
    const served = file ? packages.get(names[Number(file[1])] ?? "") : undefined;
    if (served) {
      res.end(served.tarball);
      return;
    }
    const name = decodeURIComponent(url.slice(1));
    const pkg = packages.get(name);
    if (pkg === undefined) {
      res.statusCode = 404;
      res.end("{}");
      return;
    }
    const dist = {
      tarball: `${stub.url}/files/${names.indexOf(name)}.tgz`,
      integrity: sha512(pkg.tarball),
    };
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        name,
        "dist-tags": { latest: pkg.version },
        versions: { [pkg.version]: { name, version: pkg.version, dist } },
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const stub: RegistryStub = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
  return stub;
}
