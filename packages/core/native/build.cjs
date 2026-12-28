/** Build the native game supervisor for this system, or cross-build it for Windows.
 *
 *   node build.cjs --output DIR [--windows] [--tests]
 *
 * Cross-building needs RETROPRISM_MINGW_CXX pointing at a trusted MinGW x64 C++ compiler.
 */
const { spawnSync } = require('node:child_process');
const { resolve, join } = require('node:path');

const here = __dirname;
const argv = process.argv.slice(2);
const flag = name => argv.includes(name);
const value = name => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };

const crossWindows = process.platform === 'linux' && flag('--windows');
if (!['linux', 'win32'].includes(process.platform)) throw new Error('Native supervision supports Linux and Windows');
const output = resolve(value('--output') ?? join(here, 'build', process.platform === 'win32' || crossWindows ? 'windows' : 'linux'));
const build = join(here, crossWindows ? '.build-windows' : '.build');

function run(args) {
  const result = spawnSync('cmake', args, { stdio: 'inherit', shell: false });
  if (result.error) throw new Error('CMake and a C++17 compiler are required for native process supervision');
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const cross = [];
if (crossWindows) {
  const compiler = process.env.RETROPRISM_MINGW_CXX;
  if (!compiler) throw new Error('Set RETROPRISM_MINGW_CXX to a trusted MinGW x64 C++ compiler to cross-build the Windows supervisor');
  cross.push('-DCMAKE_SYSTEM_NAME=Windows', `-DCMAKE_CXX_COMPILER=${compiler}`);
}
run(['-S', here, '-B', build, '-DCMAKE_BUILD_TYPE=Release',
  `-DCMAKE_RUNTIME_OUTPUT_DIRECTORY=${output}`, `-DCMAKE_RUNTIME_OUTPUT_DIRECTORY_RELEASE=${output}`, ...cross]);
run(['--build', build, '--config', 'Release', '--target', 'game-supervisor', '--parallel', '2']);
if (flag('--tests')) run(['--build', build, '--config', 'Release', '--target', 'supervisor-test-game', '--parallel', '2']);
