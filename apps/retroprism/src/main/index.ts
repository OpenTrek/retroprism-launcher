import { app, BrowserWindow, dialog } from 'electron';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createTray, createWindow, privilegedSchemes, serveCommands, serveInterface, StatePublisher } from '@retroprism/launcher-core';
import { commandSchemas, type Command, type GameId, type Locale, type Reply, type Snapshot } from '../shared/contracts';
import { Library } from './library';
import { locateRuntime, RuntimeError } from './runtime';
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
let settings: SettingsStore;
let publisher: StatePublisher<Snapshot>;
let tray: ReturnType<typeof createTray> | undefined;
let quitting = false;

// A folder the person chose wins; otherwise the one this machine was told to use.
const defaultHome = () => process.env.RETROPRISM_HOME || join(app.getPath('home'), 'RetroPrism');
const home = () => settings.current().home ?? defaultHome();

function snapshot(): Snapshot {
  return {
    schema: 1,
    locale: settings.current().locale ?? 'es-419',
    platform: process.platform === 'win32' ? 'Windows' : 'Linux',
    home: home(),
    runtime: { path: runtime?.path, ready: !!runtime && !library.problem, problem: library.problem },
    games: library.games(),
    ...(settings.failed ? { storageError: true } : {}),
  };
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

async function handle(command: Command, payload: Record<string, never>): Promise<Reply> {
  const value = payload as unknown as { gameId: GameId; option: string; enabled: boolean; locale?: Locale; action: string };
  switch (command) {
    case 'snapshot':
      return { ok: true, value: snapshot() };
    case 'refresh':
      await library.refresh();
      return { ok: true, value: snapshot() };
    case 'chooseDisc': {
      const chosen = game(value.gameId);
      if (!window) return { ok: false, code: 'FAILED' };
      const answer = await dialog.showOpenDialog(window, {
        title: chosen.disc.hint,
        properties: ['openFile'],
        filters: [{ name: chosen.edition, extensions: chosen.disc.extensions.map(extension => extension.replace('.', '')) }],
      });
      if (answer.canceled || answer.filePaths.length !== 1) return { ok: true, value: snapshot() };
      settings.update(current => ({ ...current, discs: { ...current.discs, [chosen.id]: answer.filePaths[0] } }));
      return { ok: true, value: snapshot() };
    }
    case 'forgetDisc': {
      const { [game(value.gameId).id]: _removed, ...rest } = settings.current().discs;
      settings.update(current => ({ ...current, discs: rest }));
      return { ok: true, value: snapshot() };
    }
    case 'prepare':
      game(value.gameId);
      // The work continues in the background; progress arrives as published state.
      library.prepare(value.gameId).catch(() => undefined);
      return { ok: true, value: snapshot() };
    case 'cancel':
      library.cancel(value.gameId);
      return { ok: true, value: snapshot() };
    case 'play':
    case 'view':
      try { await library.start(value.gameId, command); }
      catch (error) { return refused(error); }
      return { ok: true, value: snapshot() };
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
    case 'chooseHome': {
      if (!window) return { ok: false, code: 'FAILED' };
      if (library.games().some(item => item.running || item.operation)) return { ok: false, code: 'BUSY' };
      const answer = await dialog.showOpenDialog(window, { properties: ['openDirectory', 'createDirectory'] });
      if (answer.canceled || answer.filePaths.length !== 1) return { ok: true, value: snapshot() };
      settings.update(current => ({ ...current, home: answer.filePaths[0] }));
      await library.refresh();
      return { ok: true, value: snapshot() };
    }
    case 'settings':
      if (value.locale) settings.update(current => ({ ...current, locale: value.locale }));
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
    extra: () => (testing ? sessionExtras() : {}),
    onChange: () => publisher.send(),
    onLog: (id, line) => console.log(`[${id}] ${line}`),
  });
  trace('settings');
  serveInterface(resolve(__dirname, '../renderer'), { development });
  window = createWindow({
    preload: join(__dirname, '../preload/index.cjs'),
    title: 'RetroPrism',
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

  const icon = app.isPackaged ? join(process.resourcesPath, 'resources/icon.png') : join(app.getAppPath(), 'resources/icon.png');
  if (!testing && existsSync(icon)) {
    tray = createTray({
      icon, tooltip: 'RetroPrism',
      onActivate: () => { window?.show(); window?.focus(); },
      items: () => {
        const english = (settings.current().locale ?? 'es-419') === 'en';
        return [
          { label: english ? 'Open' : 'Abrir', click: () => { window?.show(); window?.focus(); } },
          { type: 'separator' },
          { label: english ? 'Quit' : 'Salir', click: () => { quitting = true; app.quit(); } },
        ];
      },
    });
  }
  trace('tray');
  await library.refresh();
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
    void library.shutdown().finally(() => app.quit());
  }
});
app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.show(); window?.focus(); });
app.on('window-all-closed', () => { if (testing) app.quit(); });
app.on('activate', () => window?.show());
