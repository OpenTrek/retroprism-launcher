import { mkdtempSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalDocument, LocalPersistenceError } from './persistence.js';

const roots: string[] = [];
const root = () => { const made = mkdtempSync(join(tmpdir(), 'retroprism-core-')); roots.push(made); return made; };
afterEach(() => { roots.length = 0; });

const shape = { parse: (value: unknown) => { const item = value as { schema: number; name: string }; if (item?.schema !== 1 || typeof item.name !== 'string') throw new Error('shape'); return item; } };

describe('a document the main process owns', () => {
  it('writes and reads a value, and reports nothing before the first write', () => {
    const document = new LocalDocument(root(), 'state.v1.json', shape);
    expect(document.read()).toBeUndefined();
    document.write({ schema: 1, name: 'dominion-wars' });
    expect(document.read()).toEqual({ schema: 1, name: 'dominion-wars' });
  });

  it('refuses a name a renderer could have chosen', () => {
    expect(() => new LocalDocument(root(), '../escape.json', shape)).toThrow(LocalPersistenceError);
    expect(() => new LocalDocument(root(), 'UPPER.json', shape)).toThrow(LocalPersistenceError);
  });

  it('keeps content it cannot read and refuses to overwrite it', () => {
    const where = root();
    writeFileSync(join(where, 'state.v1.json'), 'not json at all');
    const document = new LocalDocument(where, 'state.v1.json', shape);
    expect(() => document.read()).toThrow(LocalPersistenceError);
    expect(() => document.write({ schema: 1, name: 'x' })).toThrow(LocalPersistenceError);
  });

  it('refuses a value that does not match its shape, or one that is too large', () => {
    const document = new LocalDocument(root(), 'state.v1.json', shape, 64);
    expect(() => document.write({ schema: 2, name: 'x' } as never)).toThrow();
    expect(() => document.write({ schema: 1, name: 'x'.repeat(200) })).toThrow(LocalPersistenceError);
  });

  it('never follows a link left in its place', () => {
    const where = root(), elsewhere = root();
    const target = join(elsewhere, 'elsewhere.json');
    writeFileSync(target, '{"schema":1,"name":"elsewhere"}');
    symlinkSync(target, join(where, 'state.v1.json'));
    const document = new LocalDocument(where, 'state.v1.json', shape);
    expect(() => document.read()).toThrow(LocalPersistenceError);
  });
});
