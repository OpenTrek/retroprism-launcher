import { app, BrowserWindow, dialog, shell } from 'electron';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createTray, createWindow, privilegedSchemes, serveCommands, serveInterface, StatePublisher } from '@retroprism/launcher-core';
import { commandSchemas, type Command, type GameId, type Locale, type Reply, type Snapshot } from '../shared/contracts';
import { Catalog } from './catalog';
import { Library } from './library';
import { artRoutes, freeSpace, present, presentCatalog } from './present';
import { locateRuntime, networkEnvironment, RuntimeError } from './runtime';
import { SettingsStore } from './settings';

privilegedSchemes();

/** Milestones for a session that will not start. */
const trace = process.env.RETROPRISM_DEBUG ? (step: string) => process.stderr.write(`[retroprism] ${step}\n`) : () => undefined;
trace('loaded');

const testing = process.env.RETROPRISM_E2E === '1';
if (process.env.RETROPRISM_DATA_DIR) app.setPath('userData', resolve(process.env.RETROPRISM_DATA_DIR));
if (!testing && !app.requestSingleInstanceLock()) app.quit();

let window: BrowserWindow | undefined;
let library: Library;
let catalog: Catalog;
let settings: SettingsStore;
let publisher: StatePublisher<Snapshot>;
let tray: ReturnType<typeof createTray> | undefined;
let quitting = false;

// A folder the person chose wins; otherwise the one this machine was told to use.
const defaultHome = () => process.env.RETROPRISM_HOME || join(app.getPath('home'), 'RetroPrism');
const home = () => settings.current().home ?? defaultHome();

/** The language chosen here, or the system's own. */
const currentLocale = (): Locale => settings.current().locale ?? (app.getLocale().toLowerCase().startsWith('es') ? 'es-419' : 'en');
let space: string | undefined, loading = true;
let routes = new Map<string, string>();
function snapshot(): Snapshot {
  const games = library.games();
  return present({
    games, routes, catalog: catalog.state(), home: home(), space, history: library.history,
    locale: currentLocale(), reducedMotion: settings.current().reducedMotion ?? false,
    runtime: { path: runtime?.path, ready: !!runtime && !library.problem }, storageError: settings.failed, loading,
  });
}
/** A folder already in use gets one of its own inside, so games never mix with someone's files. */
function gamesFolder(chosen: string) {
  const inside = readdirSync(chosen).filter(name => !name.startsWith('.'));
  const ours = basename(chosen) === 'RetroPrism' || library.games().some(item => inside.includes(basename(item.folder ?? '?')));
  return !inside.length || ours ? chosen : join(chosen, 'RetroPrism');
}

/** Which pictures the interface may ask for now. */
function draw() { routes = artRoutes(library.games(), catalog.entries(), home()); }

/** Ask the runtime again, and look at what depends on its answer. */
async function refresh() {
  await Promise.all([library.refresh(), catalog.load()]);
  draw();
  space = freeSpace(home());
  loading = false;
}

const runtime = locateRuntime({ packaged: app.isPackaged, appPath: app.getAppPath(), resourcesPath: process.resourcesPath });

/** The helper that holds a game and its children together. */
function supervisor() {
  const file = process.platform === 'win32' ? 'game-supervisor.exe' : 'game-supervisor';
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'resources', 'native', file)]
    : [join(app.getAppPath(), 'resources', 'native', file), resolve(__dirname, '../../resources/native', file)];
  const found = candidates.find(existsSync);
  trace(`supervisor ${found ?? 'missing: ' + candidates.join(', ')}`);
  return found ?? candidates[0];
}

/** NAME=VALUE pairs a test may add to a game session, and nothing else. */
function sessionExtras(): Record<string, string> {
  const given = process.env.RETROPRISM_E2E_SESSION_ENV;
  if (!given) return {};
  const extras: Record<string, string> = {};
  for (const pair of given.split(',')) {
    const [name, ...rest] = pair.split('=');
    if (/^[A-Z][A-Z0-9_]*$/.test(name) && rest.length) extras[name] = rest.join('=');
  }
  return extras;
}

function refused(error: unknown): Reply {
  if (error instanceof RuntimeError) return { ok: false, code: error.code, detail: error.message };
  return { ok: false, code: 'FAILED' };
}

function game(id: GameId) {
  const found = library.games().find(item => item.id === id);
  if (!found) throw new RuntimeError('NOT_FOUND', `No game ${id}`);
  return found;
}

/** Let the person point at their disc. False when they changed their mind. */
async function chooseDisc(id: GameId) {
  const chosen = game(id);
  const answer = await dialog.showOpenDialog(window!, {
    title: chosen.disc.hint, properties: ['openFile'],
    filters: [{ name: chosen.edition, extensions: chosen.disc.extensions.map(extension => extension.replace('.', '')) }],
  });
  if (answer.canceled || answer.filePaths.length !== 1) return false;
  settings.update(current => ({ ...current, discs: { ...current.discs, [chosen.id]: answer.filePaths[0] } }));
  return true;
}
/** Preparing needs a disc the first time, and another one when the last was refused. */
async function prepare(id: GameId) {
  const chosen = game(id);
  const refusedDisc = chosen.operation?.error === 'WRONG_DISC' || chosen.operation?.error === 'NO_DISC';
  if (!chosen.status.installed && (!chosen.discPath || refusedDisc) && !await chooseDisc(id)) return;
  // The work continues in the background; progress arrives as published state.
  library.prepare(id).catch(() => undefined);
}

async function handle(command: Command, payload: Record<string, never>): Promise<Reply> {
  const value = payload as unknown as { gameId: GameId; option: string; enabled: boolean; locale?: Locale; reducedMotion?: boolean; action: string };
  switch (command) {
    case 'snapshot':
      return { ok: true, value: snapshot() };
    case 'refresh':
      await refresh();
      return { ok: true, value: snapshot() };
    case 'chooseDisc':
      await chooseDisc(value.gameId);
      return { ok: true, value: snapshot() };
    case 'forgetDisc': {
      const { [game(value.gameId).id]: _removed, ...rest } = settings.current().discs;
      settings.update(current => ({ ...current, discs: rest }));
      return { ok: true, value: snapshot() };
    }
    case 'download':
    case 'repair':
    case 'retry':
      await prepare(value.gameId);
      return { ok: true, value: snapshot() };
    case 'cancel':
      library.cancel(value.gameId);
      return { ok: true, value: snapshot() };
    case 'play':
    case 'view':
      try { await library.start(value.gameId, command); }
      catch (error) { return refused(error); }
      return { ok: true, value: snapshot() };
    case 'openFolder': {
      const chosen = game(value.gameId);
      // Only a folder the runtime reported, and only once the game is prepared.
      if (!chosen.folder || !chosen.status.installed || !existsSync(chosen.folder)) return { ok: false, code: 'NOT_PREPARED' };
      const problem = await shell.openPath(chosen.folder);
      return problem ? { ok: false, code: 'FAILED', detail: problem } : { ok: true, value: snapshot() };
    }
    case 'stop':
      try { await library.stop(value.gameId); }
      catch (error) { return refused(error); }
      return { ok: true, value: snapshot() };
    case 'option': {
      const chosen = game(value.gameId);
      if (!chosen.options.some(option => option.id === value.option)) return { ok: false, code: 'INVALID_REQUEST' };
      settings.update(current => {
        const existing = new Set(current.options[chosen.id] ?? []);
        if (value.enabled) existing.add(value.option); else existing.delete(value.option);
        return { ...current, options: { ...current.options, [chosen.id]: [...existing] } };
      });
      return { ok: true, value: snapshot() };
    }
    case 'folderSpace':
      space = freeSpace(home());
      return { ok: true, value: snapshot() };
    case 'catalog':
      return { ok: true, value: presentCatalog(catalog.entries(), routes, currentLocale()) };
    case 'refreshCatalog':
    case 'addGame':
    case 'removeGame':
      if (!runtime) return { ok: false, code: 'RUNTIME_UNAVAILABLE' };
      if (catalog.working(value.gameId) || command !== 'refreshCatalog' && library.busy(value.gameId)) return { ok: false, code: 'BUSY' };
      // The work continues in the background; progress and failures arrive as published state.
      (command === 'refreshCatalog' ? catalog.refresh() : catalog.change(command === 'addGame' ? 'install' : 'remove', value.gameId)).catch(() => undefined);
      return { ok: true, value: snapshot() };
    case 'cancelAdd':
      catalog.cancel(value.gameId);
      return { ok: true, value: snapshot() };
    case 'selectFolder': {
      if (!window) return { ok: false, code: 'FAILED' };
      if (catalog.busy || library.games().some(item => item.running || item.operation)) return { ok: false, code: 'BUSY' };
      const answer = await dialog.showOpenDialog(window, { properties: ['openDirectory', 'createDirectory'] });
      if (answer.canceled || answer.filePaths.length !== 1) return { ok: true, value: snapshot() };
      settings.update(current => ({ ...current, home: gamesFolder(answer.filePaths[0]) }));
      await refresh();
      return { ok: true, value: snapshot() };
    }
    case 'settings':
      settings.update(current => ({ ...current, ...(value.locale ? { locale: value.locale } : {}), ...(value.reducedMotion === undefined ? {} : { reducedMotion: value.reducedMotion }) }));
      return { ok: true, value: snapshot() };
    case 'window':
      if (!window) return { ok: false, code: 'FAILED' };
      if (value.action === 'minimize') window.minimize();
      if (value.action === 'maximize') window.isMaximized() ? window.unmaximize() : window.maximize();
      if (value.action === 'close') window.close();
      if (value.action === 'quit') { quitting = true; app.quit(); }
      return { ok: true, value: null };
    default:
      return { ok: false, code: 'INVALID_REQUEST' };
  }
}

app.whenReady().then(async () => {
  trace('ready');
  const development = !!process.env.ELECTRON_RENDERER_URL && !app.isPackaged;
  settings = new SettingsStore(join(app.getPath('userData'), 'state'));
  publisher = new StatePublisher<Snapshot>(() => window, snapshot);
  library = new Library({
    runtime, supervisor: supervisor(), settings, home,
    // Tests need a session they can watch without a window taking the screen.
    extra: () => ({ RETROPRISM_LANG: currentLocale() === 'en' ? 'en' : 'es', ...(testing ? sessionExtras() : {}) }),
    onChange: () => publisher.send(),
    onLog: (id, line) => console.log(`[${id}] ${line}`),
  });
  catalog = new Catalog({
    runtime, home, environment: networkEnvironment,
    onGames: () => library.refresh(),
    onList: draw,
    onChange: () => publisher.send(),
    onLog: (id, line) => console.log(`[${id}] ${line}`),
  });
  trace('settings');
  serveInterface(resolve(__dirname, '../renderer'), { development, lookup: path => routes.get(path) });
  const icon = app.isPackaged ? join(process.resourcesPath, 'resources/icon.png') : join(app.getAppPath(), 'resources/icon.png');
  window = createWindow({
    preload: join(__dirname, '../preload/index.cjs'),
    title: 'RetroPrism',
    icon: existsSync(icon) ? icon : undefined,
    development,
    packaged: app.isPackaged,
    testing,
  });
  trace('window');
  serveCommands<Snapshot>({ window, schemas: commandSchemas, handle: (command, payload) => handle(command as Command, payload as Record<string, never>) });
  window.on('close', event => { if (!quitting && !testing && tray) { event.preventDefault(); window?.hide(); } });
  window.once('ready-to-show', () => { if (!testing) window?.show(); });
  if (process.env.ELECTRON_RENDERER_URL && !app.isPackaged) await window.loadURL(process.env.ELECTRON_RENDERER_URL);
  else await window.loadURL('app://launcher/index.html');
  trace('loaded interface');

  if (!testing && existsSync(icon)) {
    tray = createTray({
      icon, tooltip: 'RetroPrism',
      onActivate: () => { window?.show(); window?.focus(); },
      items: () => {
        const english = (currentLocale()) === 'en';
        return [
          { label: english ? 'Open' : 'Abrir', click: () => { window?.show(); window?.focus(); } },
          { type: 'separator' },
          { label: english ? 'Quit' : 'Salir', click: () => { quitting = true; app.quit(); } },
        ];
      },
    });
  }
  trace('tray');
  await refresh();
  trace('library');
  publisher.send();
});

let closing = false;
app.on('before-quit', event => {
  quitting = true;
  publisher?.stop();
  if (library && !closing) {
    closing = true;
    event.preventDefault();
    catalog?.shutdown();
    void library.shutdown().finally(() => app.quit());
  }
});
app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.show(); window?.focus(); });
app.on('window-all-closed', () => { if (testing) app.quit(); });
app.on('activate', () => window?.show());
