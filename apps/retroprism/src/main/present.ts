import { statfsSync, existsSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative } from 'node:path';
import type { Operation as ShownOperation } from '@retroprism/launcher-core/renderer';
import type { Locale, RuntimeGame, Snapshot } from '../shared/contracts';

const PLACEHOLDER = '/art/placeholder.svg';
const KINDS = ['cover', 'backdrop'] as const;

/** Art a profile declares, by the address the interface asks for. Images inside the runtime only. */
export function artRoutes(games: RuntimeGame[], runtime?: string) {
  const routes = new Map<string, string>();
  if (!runtime) return routes;
  for (const game of games) for (const kind of KINDS) {
    const path = game.art[kind];
    if (!path || !isAbsolute(path) || !['.webp', '.png', '.jpg'].includes(extname(path))) continue;
    const inside = relative(runtime, path);
    if (inside.startsWith('..') || isAbsolute(inside) || !existsSync(path)) continue;
    routes.set(`/game-art/${game.id}/${kind}`, path);
  }
  return routes;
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

export function present({ games, routes, locale, reducedMotion, home, space, history, runtime, storageError, loading }: {
  games: RuntimeGame[]; routes: Map<string, string>; locale: Locale; reducedMotion: boolean; home: string; space?: string;
  history: Snapshot['history']; runtime: Snapshot['runtime']; storageError: boolean; loading: boolean;
}): Snapshot {
  const platform = process.platform === 'win32' ? 'Windows' : 'Linux';
  const art = (id: string, kind: string) => routes.has(`/game-art/${id}/${kind}`) ? `/game-art/${id}/${kind}` : PLACEHOLDER;
  const installed = games.filter(game => game.status.installed);
  return {
    operationsMode: 'native', locale, platform, connected: true, runtime,
    games: games.map(game => ({
      id: game.id, name: game.name, displayTitle: game.title, series: game.series, edition: game.edition,
      descriptionKey: `about_${game.id}`, requirementsKey: 'ownDisc', cover: art(game.id, 'cover'), backdrop: art(game.id, 'backdrop'),
      totalBytes: game.disc.bytes ?? 0, version: version(game.edition), platforms: [platform],
    })),
    installations: installed.map(game => ({ gameId: game.id, version: version(game.edition), folder: game.folder ?? home })),
    operations: games.flatMap(shown), history, running: games.filter(game => game.running).map(game => game.id),
    authorized: installed.map(game => game.id),
    settings: { folder: home, reducedMotion },
    ...(space ? { nativeFolder: { folder: home, availableBytes: space } } : {}),
    ...(loading ? { loading } : {}),
    ...(storageError ? { localStorageError: true } : {}),
    details: Object.fromEntries(games.map(({ id, disc, discPath, options, status, viewer, experimental, lastExit }) =>
      [id, { disc, discPath, options, status, viewer, experimental, lastExit }])),
  };
}
const version = (edition: string) => edition.split(' ').at(-1)!;
