// The last touches on an installed copy, before it is wrapped up: only the parts for this system, the full package.json that updates compare with, and on a Mac the free signature every Mac app needs to run at all.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
exports.default = async ({ appOutDir, electronPlatformName: os, arch, packager }) => {
  const mac = os === 'darwin', bundle = path.join(appOutDir, `${packager.appInfo.productFilename}.app`), app = path.join(mac ? path.join(bundle, 'Contents/Resources') : path.join(appOutDir, 'resources'), 'app'), cpu = { 1: 'x64', 3: 'arm64' }[arch];
  fs.copyFileSync(path.join(packager.projectDir, 'package.json'), path.join(app, 'package.json'));
  for (const v of fs.readdirSync(path.join(app, 'node_modules/onnxruntime-node/bin'))) { const d = path.join(app, 'node_modules/onnxruntime-node/bin', v); for (const o of fs.readdirSync(d)) for (const c of fs.readdirSync(path.join(d, o))) if (o !== os || c !== cpu) fs.rmSync(path.join(d, o, c), { recursive: true, force: true }); }
  if (mac) execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' });
};
