import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { hostEnvironment } from '@retroprism/launcher-core';
import type { Readable } from 'node:stream';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** One answer line from the game command: it only ever writes JSON objects. */
export interface Answer { event: string; [key: string]: unknown; }

export class RuntimeError extends Error {
  constructor(readonly code: string, message: string, readonly exitCode?: number) { super(message); }
}

/** Exit codes of runtime/cli.py, turned into the launcher's own codes. */
const CODES: Record<number, string> = {
  2: 'INVALID_REQUEST', 3: 'NOT_FOUND', 4: 'NOT_PREPARED', 5: 'LAUNCH_FAILED',
  10: 'NO_DISC', 11: 'WRONG_DISC', 12: 'MISSING_DEPENDENCY', 13: 'NO_DISC', 14: 'FAILED',
  15: 'OFFLINE', 16: 'INTEGRITY', 17: 'IN_USE',
};

export interface RuntimeLocation { path: string; python: string; }

/**
 * Where the prepared RetroPrism runtime lives: the copy shipped beside the
 * launcher, the one a developer points at, or the checkout next to this one.
 */
export function locateRuntime({ packaged, appPath, resourcesPath }: { packaged: boolean; appPath: string; resourcesPath: string }): RuntimeLocation | undefined {
  const candidates = [
    process.env.RETROPRISM_RUNTIME,
    packaged ? join(resourcesPath, 'resources', 'runtime') : undefined,
    packaged ? undefined : resolve(appPath, '../../../retroprism'),
    packaged ? undefined : resolve(appPath, '../../../../retroprism'),
  ].filter((value): value is string => !!value);
  for (const candidate of candidates) {
    const path = resolve(candidate);
    if (!existsSync(join(path, 'runtime', 'cli.py'))) continue;
    const bundled = [join(path, 'python', 'bin', 'python3'), join(path, 'python', 'python.exe')].find(existsSync);
    return { path, python: bundled ?? (process.platform === 'win32' ? 'python' : 'python3') };
  }
  return undefined;
}

/** What every game command is told, and a game session too, so both see the same games. */
export function runtimeEnvironment(home: string): Record<string, string> {
  const games = process.env.RETROPRISM_GAMES;
  return { RETROPRISM_HOME: home, PYTHONDONTWRITEBYTECODE: '1', ...(games ? { RETROPRISM_GAMES: games } : {}) };
}

/** How this network is reached. Only the catalog has any use for it. */
export function networkEnvironment() {
  const names = ['HTTPS_PROXY', 'https_proxy', 'NO_PROXY', 'no_proxy', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'RETROPRISM_INDEX'];
  return Object.fromEntries(names.flatMap(name => process.env[name] ? [[name, process.env[name]!]] : []));
}

export interface RunOptions {
  /** Where prepared games are kept. */
  home: string;
  environment?: Record<string, string>;
  onAnswer?: (answer: Answer) => void;
  onLog?: (line: string) => void;
  signal?: AbortSignal;
}

/**
 * Run one game command. Answers arrive as they are printed, so a long
 * preparation reports progress; everything else the work writes is a log line.
 */
export function run(runtime: RuntimeLocation, argv: string[], options: RunOptions): Promise<Answer[]> {
  const answers: Answer[] = [];
  const child = spawn(runtime.python, [join(runtime.path, 'runtime', 'cli.py'), ...argv], {
    cwd: runtime.path, shell: false, windowsHide: true,
    // Only what the runtime needs: this process may hold things a game command has no business seeing.
    env: hostEnvironment({ ...runtimeEnvironment(options.home), ...options.environment }),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return collect(child, answers, options);
}

function collect(child: ChildProcessByStdio<null, Readable, Readable>, answers: Answer[], options: RunOptions) {
  return new Promise<Answer[]>((resolve_, reject) => {
    const stop = () => { child.kill('SIGTERM'); };
    options.signal?.addEventListener('abort', stop, { once: true });
    lines(child.stdout, line => {
      let answer: Answer;
      try { answer = JSON.parse(line) as Answer; } catch { options.onLog?.(line); return; }
      answers.push(answer);
      options.onAnswer?.(answer);
    });
    lines(child.stderr, line => options.onLog?.(line));
    child.once('error', () => reject(new RuntimeError('RUNTIME_UNAVAILABLE', 'The RetroPrism runtime could not be started')));
    child.once('close', (code, signal) => {
      options.signal?.removeEventListener('abort', stop);
      if (options.signal?.aborted) return reject(new RuntimeError('BUSY', 'The work was stopped'));
      if (code === 0) return resolve_(answers);
      const failure = [...answers].reverse().find(answer => answer.event === 'error');
      reject(new RuntimeError(CODES[code ?? -1] ?? 'FAILED',
        String(failure?.message ?? (signal ? `Stopped by ${signal}` : `The game command failed with code ${code}`)), code ?? undefined));
    });
  });
}

function lines(stream: NodeJS.ReadableStream, each: (line: string) => void) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    buffer += chunk;
    // A single enormous line can only come from a broken tool; drop it.
    if (buffer.length > 1024 * 1024) buffer = buffer.slice(-4096);
    for (let at = buffer.indexOf('\n'); at !== -1; at = buffer.indexOf('\n')) {
      const line = buffer.slice(0, at).trimEnd();
      buffer = buffer.slice(at + 1);
      if (line) each(line);
    }
  });
}
