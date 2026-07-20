const path = require('node:path');
const { spawnSync } = require('node:child_process');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin' || process.env.CSC_LINK) return;

  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  const entitlements = path.join(context.packager.projectDir, 'electron', 'entitlements.mac.plist');
  const result = spawnSync('codesign', ['--force', '--deep', '--sign', '-', '--entitlements', entitlements, appPath], {
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`macOSのローカル署名に失敗しました: ${result.stderr || result.stdout}`);
  }
};
