import { spawn } from 'node:child_process';
export interface NativeExit { confirmed: boolean; exitCode?: number; }
/**
 * The variables a child may see: a session's own environment can hold tokens,
 * keys and proxies that have nothing to do with running a game.
 */
const ALLOWED = ['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE', 'TMPDIR',
  'DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME',
  'XDG_DATA_HOME', 'DBUS_SESSION_BUS_ADDRESS', 'PULSE_SERVER', 'SystemRoot', 'WINDIR', 'PATHEXT', 'TEMP',
  'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'USERNAME', 'HOMEDRIVE', 'HOMEPATH'];

/** That allowlist, plus whatever the caller means to pass on. */
export function hostEnvironment(extra: Record<string, string> = {}) {
  const environment: NodeJS.ProcessEnv = {};
  for (const name of ALLOWED) if (process.env[name]) environment[name] = process.env[name];
  return { ...environment, ...extra };
}

/** The same, with the folder a game may write to. */
export function gameEnvironment(runtime: string, extra: Record<string, string> = {}, variable = 'GAME_LAUNCHER_USER_DATA') {
  return hostEnvironment({ ...extra, [variable]: runtime });
}
/** Internal main capability: callers validate paths and authorize before invoking. */
export function startNativeGame(helper: string, executable: string, cwd: string, arguments_: string[], runtime: string, extra: Record<string, string> = {}) {
  const child = spawn(helper, [executable, cwd, ...arguments_], { shell: false, windowsHide: true, env: gameEnvironment(runtime, extra), stdio: 'pipe' });
  let resolveStart!: () => void, rejectStart!: (error: Error) => void, resolveClose!: (exit: NativeExit) => void;
  const started = new Promise<void>((resolve, reject) => { resolveStart = resolve; rejectStart = reject; });
  const closed = new Promise<NativeExit>(resolve => { resolveClose = resolve; });
  let didStart = false, didFinish = false, explicitFailure = false, spawnFailure = false, exitCode: number | undefined, buffer = '';
  const fail = () => rejectStart(new Error('Native game could not be started'));
  const timeout = setTimeout(() => { child.stdin.end('S\n'); fail(); }, 10_000); timeout.unref();
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    buffer += chunk;
    if (buffer.length > 4096) { child.stdin.end('S\n'); fail(); return; }
    for (let newline = buffer.indexOf('\n'); newline !== -1; newline = buffer.indexOf('\n')) {
      const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
      try {
        const message = JSON.parse(line);
        if (message.event === 'started' && !didStart) { didStart = true; clearTimeout(timeout); resolveStart(); }
        else if (message.event === 'finished' && didStart && Number.isInteger(message.exitCode)) { didFinish = true; exitCode = message.exitCode; }
        else if (message.event === 'error') { explicitFailure = true; fail(); }
        else throw new Error();
      } catch { child.stdin.end('S\n'); fail(); }
    }
  });
  child.stderr.resume(); child.stdin.on('error', () => {});
  child.once('error', () => { spawnFailure = true; fail(); });
  child.once('close', () => { clearTimeout(timeout); resolveClose({ confirmed: didFinish || (!didStart && (spawnFailure || explicitFailure)), exitCode }); if (!didStart) fail(); });
  async function stop() {
    child.stdin.end('S\n'); let timeout: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([closed, new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Game processes are still closing')), 5000); timeout.unref(); })]); }
    finally { clearTimeout(timeout); }
  }
  return { child, started, closed, stop };
}
export type NativeGame = ReturnType<typeof startNativeGame>;
