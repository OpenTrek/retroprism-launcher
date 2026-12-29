/** Build the AppImage with a prepared RetroPrism runtime inside.
 *
 *   RETROPRISM_PACKAGE=/path/to/runtime pnpm package:linux
 *
 * runtime/package/build.sh in the RetroPrism repository makes that folder, with
 * the games that should work without a download already inside.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const runtime = resolve(process.env.RETROPRISM_PACKAGE ?? '');
const complete = process.env.RETROPRISM_PACKAGE && ['runtime/cli.py', 'runtime/catalog.py', 'python/bin/python3', 'games'].every(file => existsSync(join(runtime, file)))
  && readdirSync(join(runtime, 'games')).some(game => existsSync(join(runtime, 'games', game, 'profile.json')));
if (!complete) {
  console.error('Point RETROPRISM_PACKAGE at a complete RetroPrism runtime package, with at least one game.'); process.exit(1);
}
// electron-builder reads this path relative to the project, and only warns when nothing is there.
const output = process.env.RETROPRISM_OUTPUT ?? 'release';
const env = { ...process.env, RETROPRISM_PACKAGE: relative(process.cwd(), runtime) };
for (const [command, ...args] of [['pnpm', 'build'], ['pnpm', 'exec', 'electron-builder', '--linux', 'AppImage', '--x64', '--publish', 'never', `-c.directories.output=${output}`]]) {
  const { status } = spawnSync(command, args, { stdio: 'inherit', env });
  if (status) process.exit(status);
}
// electron-builder has its own idea of what is not worth copying.
const missing = readdirSync(runtime, { recursive: true }).filter(file => !existsSync(join(output, 'linux-unpacked/resources/resources/runtime', file)));
if (missing.length) { console.error(`The package left out: ${missing.join(', ')}`); process.exit(1); }
