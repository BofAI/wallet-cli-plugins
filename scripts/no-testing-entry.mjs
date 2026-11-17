// An esbuild plugin for production builds: fails when any module imports the SDK testing entry,
// which inlines a second copy of the wallet-cli core (its own dry-run guard and signing service).
const SPECIFIER = /^@tron-walletcli\/plugin-sdk\/testing(\/.*)?$/;
const FILE = /[\\/]plugin-sdk[\\/](dist[\\/]testing\.mjs|src[\\/]testing\.ts)$/;

const refusal = (importer) => ({
  errors: [
    {
      text: `${importer} imports @tron-walletcli/plugin-sdk/testing, which is for tests only and must not be bundled into a plugin`,
    },
  ],
});

export const noTestingEntry = {
  name: "no-plugin-sdk-testing",
  setup(build) {
    build.onResolve({ filter: SPECIFIER }, (args) => refusal(args.importer));
    // The same module reached through a path instead of the package specifier.
    build.onLoad({ filter: FILE }, (args) => refusal(args.path));
  },
};
