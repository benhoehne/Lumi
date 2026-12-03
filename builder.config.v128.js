// electron-builder configuration for the local Core 1.28 build ("Lumi v128").
//
// It starts from builder.config.js and changes only what is needed so that the app
//   - can be installed next to the stock Lumi (own appId, own product name, own data folder),
//   - is built for Apple Silicon only, unsigned or ad-hoc signed, without notarization,
//   - never offers updates (no update feed is written into the app).
//
// Build with:  npm run build:mac:v128:dir   or   npm run build:mac:v128
const base = require('./builder.config.js');

module.exports = {
  ...base,
  appId: 'education.lumi.lumi.v128',
  productName: 'Lumi v128',
  // Electron derives app.name and with it the default userData folder from productName in the
  // package.json inside the app. This gives ~/Library/Application Support/Lumi v128 on macOS.
  extraMetadata: { productName: 'Lumi v128' },
  // The v128 library set must stay outside the asar archive: it is copied into the user data
  // folder at start (src/ops/libraries_copy.ts).
  asarUnpack: ['assets/h5p/libraries/**', 'assets/h5p/libraries-v128/**'],
  // The only native module is dtrace-provider, an optional dependency of bunyan that bunyan loads
  // inside try/catch. Skipping the rebuild lets the build run without Xcode tools and on a
  // different platform (cross-build).
  npmRebuild: false,
  // Ad-hoc signature on macOS hosts (see the script); other hosts leave the bundle unsigned.
  afterPack: './scripts/adhoc-sign.js',
  mac: {
    ...base.mac,
    // Not 'education.lumi.lumi': the id of the stock app.
    category: 'public.app-category.education',
    identity: null,
    hardenedRuntime: false,
    gatekeeperAssess: false,
    notarize: false,
    target: [{ target: 'dmg', arch: ['arm64'] }],
    // The stock config copies the Electron framework of the build host into Resources. That is a
    // workaround for its signed release build and not needed for a local unsigned build.
    extraResources: []
  },
  // No app-update.yml is written, so the updater of the stock app cannot replace this app.
  publish: null
};
