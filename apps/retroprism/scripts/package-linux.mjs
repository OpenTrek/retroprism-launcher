/** Build the AppImage with a prepared RetroPrism runtime inside.
 *
 *   RETROPRISM_PACKAGE=/path/to/runtime pnpm package:linux
 *
 * runtime/package/build.sh in the RetroPrism repository makes that folder.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const runtime = resolve(process.env.RETROPRISM_PACKAGE ?? '');
const needed = ['runtime/cli.py', 'python/bin/python3', 'prebuilt/dominion.template', 'prebuilt/i386/ld-linux.so.2'];
if (!process.env.RETROPRISM_PACKAGE || needed.some(file => !existsSync(join(runtime, file)))) {
  console.error('Point RETROPRISM_PACKAGE at a complete RetroPrism runtime package.'); process.exit(1);
}
// electron-builder reads this path relative to the project, and only warns when nothing is there.
const output = process.env.RETROPRISM_OUTPUT ?? 'release';
const env = { ...process.env, RETROPRISM_PACKAGE: relative(process.cwd(), runtime) };
for (const [command, ...args] of [['pnpm', 'build'], ['pnpm', 'exec', 'electron-builder', '--linux', 'AppImage', '--x64', '--publish', 'never', `-c.directories.output=${output}`]]) {
  const { status } = spawnSync(command, args, { stdio: 'inherit', env });
  if (status) process.exit(status);
}
const missing = needed.filter(file => !existsSync(join(output, 'linux-unpacked/resources/resources/runtime', file)));
if (missing.length) { console.error(`The package left out: ${missing.join(', ')}`); process.exit(1); }
