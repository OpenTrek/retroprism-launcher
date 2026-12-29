import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CatalogEntry, RuntimeGame } from '../shared/contracts';
import { artRoutes, presentCatalog } from './present';

const at = (...parts: string[]) => { const path = join(...parts); mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, 'x'); return path; };
const entry = (id: string, cover?: string): CatalogEntry => ({
  id, version: '1.2.0', name: id, edition: 'USA', size: 1, usable: true, installed: null, source: null, update: false, cover,
  about: 'In English.', translations: { es: { about: 'En español.' } },
});

describe('the pictures the interface may load', () => {
  it('serves a module its own art, wherever the module is, and nothing else', () => {
    const root = mkdtempSync(join(tmpdir(), 'retroprism-art-'));
    const directory = join(root, 'anywhere', 'demo'), cover = at(directory, 'art', 'cover.webp');
    const secret = at(root, 'secret.png'); symlinkSync(secret, join(directory, 'art', 'link.png'));
    const game = (art: RuntimeGame['art']) => [{ id: 'demo', directory, art } as RuntimeGame];
    expect([...artRoutes(game({ cover }), [], root)]).toEqual([['/game-art/demo/cover', cover]]);
    for (const path of [secret, join(directory, 'art', 'link.png'), join(directory, '..', '..', 'secret.png'), at(directory, 'profile.json'), 'cover.webp'])
      expect(artRoutes(game({ cover: path }), [], root).size).toBe(0);
  });

  it('serves catalog covers from the folder that keeps them only', () => {
    const home = mkdtempSync(join(tmpdir(), 'retroprism-covers-'));
    const cover = at(home, '.modules', '.covers', 'abc.webp'), other = at(home, 'saves', 'picture.png');
    const routes = artRoutes([], [entry('one', cover), entry('two', other), entry('three')], home);
    expect([...routes]).toEqual([['/catalog-art/one', cover]]);
    expect(presentCatalog([entry('one', cover), entry('two', other)], routes, 'es-419').map(game => [game.cover, game.about]))
      .toEqual([['/catalog-art/one?v=1.2.0', 'En español.'], ['/art/placeholder.svg', 'En español.']]);
    expect(presentCatalog([entry('one', cover)], routes, 'en')[0].about).toBe('In English.');
  });
});
