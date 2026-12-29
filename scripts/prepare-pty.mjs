import { access, chmod, constants, lstat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// node-pty uses an external Mach-O executable, not just its native addon.
// Repair npm's file mode before tests and before electron-builder copies it.
if (process.platform === 'darwin') {
  const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
  let found = false;
  for (const dir of ['build/Release', 'build/Debug', `prebuilds/darwin-${process.arch}`]) {
    const path = join(root, 'node_modules/node-pty', dir, 'spawn-helper');
    const info = await lstat(path).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!info) continue;
    if (!info.isFile() || info.nlink !== 1 || await realpath(path) !== path)
      throw Error('Invalid node-pty spawn-helper');
    await chmod(path, 0o755);
    await access(path, constants.X_OK);
    console.log(`node-pty ${dir}/spawn-helper: ${(info.mode & 0o777).toString(8)} -> 755`);
    found = true;
  }
  if (!found) throw Error('Missing native node-pty spawn-helper');
}
