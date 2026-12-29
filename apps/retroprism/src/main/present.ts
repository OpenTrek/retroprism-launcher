import { realpathSync, statfsSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative } from 'node:path';
import type { Operation as ShownOperation } from '@retroprism/launcher-core/renderer';
import type { CatalogEntry, CatalogGame, Locale, RuntimeGame, Snapshot, Translations } from '../shared/contracts';

const PLACEHOLDER = '/art/placeholder.svg';
const KINDS = ['cover', 'backdrop'] as const;

/** Images inside one folder only, whatever links lead there. */
function image(folder: string, path?: string | null) {
  if (!path || !isAbsolute(path) || !['.webp', '.png', '.jpg'].includes(extname(path))) return undefined;
  try {
    const real = realpathSync(path), inside = relative(realpathSync(folder), real);
    return inside.startsWith('..') || isAbsolute(inside) ? undefined : real;
  } catch { return undefined; }
}

/** The art games bring, and the covers of the catalog, by the address the interface asks for. */
export function artRoutes(games: RuntimeGame[], catalog: CatalogEntry[], home: string) {
  const routes = new Map<string, string>();
  for (const game of games) for (const kind of KINDS) {
    const path = image(game.directory, game.art[kind]);
    if (path) routes.set(`/game-art/${game.id}/${kind}`, path);
  }
  for (const game of catalog) {
    const path = image(join(home, '.modules', '.covers'), game.cover);
    if (path) routes.set(`/catalog-art/${game.id}`, path);
  }
  return routes;
}

/** A game's words in one language. What it does not translate stays in its own. */
function words(game: { about?: string; translations?: Translations }, locale: Locale) {
  return game.translations?.[locale] ?? game.translations?.[locale.split('-')[0]] ?? {};
}

export function presentCatalog(entries: CatalogEntry[], routes: Map<string, string>, locale: Locale): CatalogGame[] {
  return entries.map(({ translations, cover: _cover, ...game }) => {
    const address = `/catalog-art/${game.id}`;
    return { ...game, about: words({ translations }, locale).about ?? game.about, cover: routes.has(address) ? `${address}?v=${game.version}` : PLACEHOLDER };
  });
}

/** Free space where the games go, even before that folder exists. */
export function freeSpace(folder: string) {
  for (let path = folder; ; path = dirname(path)) {
    try { const disk = statfsSync(path, { bigint: true }); return String(disk.bavail * disk.bsize); }
    catch { if (path === dirname(path)) return undefined; }
  }
}

function shown({ id, operation, status, disc }: RuntimeGame): ShownOperation[] {
  if (!operation) return [];
  // Only checking the disc is measured in bytes: the runtime reports the rest as a share.
  const measured = operation.stage === 'verify' && !operation.error ? disc.bytes ?? 0 : 0;
  const done = Math.round(measured * operation.progress / 100);
  return [{
    id: `prepare-${id}`, gameId: id, type: status.installed ? 'update' : 'install',
    stage: operation.error ? 'error' : operation.stage === 'verify' ? 'verifying' : 'installing',
    progress: operation.progress, indeterminate: !operation.error && !['verify', 'extract', 'bake'].includes(operation.stage),
    ...(operation.stage === 'bake' && !operation.error ? { stageKey: 'buildingHd' } : {}),
    downloadedBytes: done, totalBytes: measured, speed: 0, error: operation.error,
    actions: operation.error ? ['retry', 'cancel'] : ['cancel'],
  }];
}

export function present({ games, catalog, routes, locale, reducedMotion, home, space, history, runtime, storageError, loading }: {
  games: RuntimeGame[]; catalog: Snapshot['catalog']; routes: Map<string, string>; locale: Locale; reducedMotion: boolean; home: string; space?: string;
  history: Snapshot['history']; runtime: Snapshot['runtime']; storageError: boolean; loading: boolean;
}): Snapshot {
  const platform = process.platform === 'win32' ? 'Windows' : 'Linux';
  // The version is part of the address, so an update never shows the old picture.
  const art = ({ id, moduleVersion }: RuntimeGame, kind: string) => routes.has(`/game-art/${id}/${kind}`) ? `/game-art/${id}/${kind}?v=${moduleVersion}` : PLACEHOLDER;
  const installed = games.filter(game => game.status.installed);
  return {
    operationsMode: 'native', locale, platform, connected: true, runtime, catalog,
    ...(runtime.ready ? { emptyReason: 'noGames' } : {}),
    games: games.map(game => ({
      id: game.id, name: game.name, displayTitle: game.title, series: game.series, edition: game.edition,
      description: words(game, locale).about ?? game.about, requirementsKey: 'ownDisc', cover: art(game, 'cover'), backdrop: art(game, 'backdrop'),
      totalBytes: game.disc.bytes ?? 0, version: version(game.edition), platforms: [platform],
    })),
    installations: installed.map(game => ({ gameId: game.id, version: version(game.edition), folder: game.folder ?? home })),
    operations: games.flatMap(shown), history, running: games.filter(game => game.running).map(game => game.id),
    authorized: installed.map(game => game.id),
    settings: { folder: home, reducedMotion },
    ...(space ? { nativeFolder: { folder: home, availableBytes: space } } : {}),
    ...(loading ? { loading } : {}),
    ...(storageError ? { localStorageError: true } : {}),
    details: Object.fromEntries(games.map(({ id, disc, discPath, options, status, viewer, experimental, lastExit, translations }) => {
      const said = words({ translations }, locale);
      return [id, {
        disc: { ...disc, hint: said.disc ?? disc.hint }, discPath, status, viewer, experimental, lastExit,
        options: options.map(option => ({ ...option, ...said.options?.[option.id] })),
      }];
    })),
  };
}
const version = (edition: string) => edition.split(' ').at(-1)!;
