'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { createVSIX } = require('@vscode/vsce');

async function main() {
  const extensionRoot = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json'), 'utf8'));
  // npm resolves macOS /var symlinks to /private/var. Use the real path too so
  // vsce's path.relative calculations cannot turn staged files into ../ paths.
  const stagingRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'coding-lecture-vsix-')));
  const outputPath = path.join(extensionRoot, `${manifest.name}-${manifest.version}.vsix`);
  try {
    for (const file of ['package.json', 'package-lock.json', 'jsconfig.json', '.vscodeignore']) {
      const source = path.join(extensionRoot, file);
      if (fs.existsSync(source)) fs.copyFileSync(source, path.join(stagingRoot, file));
    }
    fs.cpSync(path.join(extensionRoot, 'src'), path.join(stagingRoot, 'src'), { recursive: true });

    const wsManifest = require.resolve('ws/package.json', { paths: [extensionRoot] });
    const wsRoot = path.dirname(wsManifest);
    const stagedWs = path.join(stagingRoot, 'node_modules', 'ws');
    fs.mkdirSync(path.dirname(stagedWs), { recursive: true });
    fs.cpSync(wsRoot, stagedWs, { recursive: true });

    await createVSIX({
      cwd: stagingRoot,
      packagePath: outputPath,
      allowMissingRepository: true,
      skipLicense: true,
    });
  } finally {
    fs.rmSync(stagingRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
