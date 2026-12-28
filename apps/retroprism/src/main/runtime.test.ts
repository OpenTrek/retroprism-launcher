import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { locateRuntime, run } from './runtime';
import { executable } from './library';

function runtimeAt(root: string) {
  mkdirSync(join(root, 'runtime'), { recursive: true });
  writeFileSync(join(root, 'runtime', 'cli.py'), '# a game command\n');
  return root;
}

describe('finding the RetroPrism runtime', () => {
  it('uses the folder it was told about', () => {
    const root = runtimeAt(mkdtempSync(join(tmpdir(), 'retroprism-runtime-')));
    process.env.RETROPRISM_RUNTIME = root;
    try {
      expect(locateRuntime({ packaged: false, appPath: '/nowhere', resourcesPath: '/nowhere' })?.path).toBe(root);
    } finally { delete process.env.RETROPRISM_RUNTIME; }
  });

  it('reports nothing when no folder holds a game command', () => {
    const empty = mkdtempSync(join(tmpdir(), 'retroprism-empty-'));
    expect(locateRuntime({ packaged: true, appPath: empty, resourcesPath: empty })).toBeUndefined();
  });
});

describe('running a game command', () => {
  const python = executable('python3');

  it('reads the answers and leaves everything else as logs', async () => {
    if (!python) return;
    const root = mkdtempSync(join(tmpdir(), 'retroprism-answers-'));
    mkdirSync(join(root, 'runtime'));
    writeFileSync(join(root, 'runtime', 'cli.py'), [
      'import sys',
      'print("not json", file=sys.stderr)',
      'print(\'{"event": "stage", "name": "verify", "progress": 0.5}\')',
      'print(\'{"event": "ready"}\')',
    ].join('\n'));
    const logs: string[] = [];
    const answers = await run({ path: root, python }, ['list'], { home: root, onLog: line => logs.push(line) });
    expect(answers.map(answer => answer.event)).toEqual(['stage', 'ready']);
    expect(logs).toContain('not json');
  });

  it('turns an exit code into the launcher s own refusal', async () => {
    if (!python) return;
    const root = mkdtempSync(join(tmpdir(), 'retroprism-refusal-'));
    mkdirSync(join(root, 'runtime'));
    writeFileSync(join(root, 'runtime', 'cli.py'), [
      'import sys',
      'print(\'{"event": "error", "code": 11, "message": "not the supported release"}\')',
      'sys.exit(11)',
    ].join('\n'));
    await expect(run({ path: root, python }, ['prepare'], { home: root }))
      .rejects.toMatchObject({ code: 'WRONG_DISC', message: 'not the supported release' });
  });
});
