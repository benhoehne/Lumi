// electron-builder afterPack hook: ad-hoc signs the .app on a macOS host.
//
// The build is not signed with a developer identity (identity: null), but Apple Silicon only starts
// binaries with a valid signature. Electron's own binaries carry one; changes made while packing
// invalidate the seal of the bundle. An ad-hoc signature ("-") restores it. On other hosts, or
// without codesign, the hook does nothing and the bundle stays as packed.
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function adhocSign(context) {
  if (
    context.electronPlatformName !== 'darwin' ||
    process.platform !== 'darwin'
  ) {
    return;
  }
  const app = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`
  );
  console.log(`  • ad-hoc signing ${app}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], {
    stdio: 'inherit'
  });
};
