import { existsSync, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { startNativeGame, type NativeGame } from '@retroprism/launcher-core';
import type { HistoryEntry } from '@retroprism/launcher-core/renderer';
import type { RuntimeGame, GameId, GameOption, GameStatus, Operation, Stage, Translations } from '../shared/contracts';
import { run, RuntimeError, runtimeEnvironment, type Answer, type RuntimeLocation } from './runtime';
import type { SettingsStore } from './settings';

interface Listed {
  id: GameId; name: string; version: string; directory: string; about?: string; translations?: Translations; title?: string; series?: string; edition: string; experimental: boolean; viewer: boolean;
  dump: { extensions: string[]; hint: string; bytes?: number };
  options: { id: string; name?: string; summary: string; requires?: string }[];
  art?: { cover?: string; backdrop?: string };
}

export interface LibraryOptions {
  runtime?: RuntimeLocation;
  supervisor: string;
  settings: SettingsStore;
  home: () => string;
  /** Extra variables a session needs, for tests that must keep a window hidden. */
  extra?: () => Record<string, string>;
  onChange: () => void;
  onLog?: (game: string, line: string) => void;
}

/** Every game the runtime offers, what it needs, and what it is doing now. */
export class Library {
  private listed: Listed[] = [];
  private status = new Map<GameId, GameStatus>();
  private folders = new Map<GameId, string>();
  private operations = new Map<GameId, { operation: Operation; stop: AbortController }>();
  private sessions = new Map<GameId, NativeGame>();
  private failures = new Map<GameId, number>();
  /** Games this launcher asked to close: their exit code is not a failure. */
  private stopping = new Set<GameId>();
  problem?: string;
  readonly history: HistoryEntry[] = [];

  constructor(private readonly options: LibraryOptions) {}

  get ready() { return !!this.options.runtime; }

  games(): RuntimeGame[] {
    const settings = this.options.settings.current();
    return this.listed.map(game => {
      const chosen = settings.options[game.id] ?? [];
      const options: GameOption[] = game.options.map(option => ({ ...option, enabled: chosen.includes(option.id) }));
      return {
        id: game.id, moduleVersion: game.version, directory: game.directory, about: game.about, translations: game.translations, name: game.name, title: game.title, series: game.series, art: game.art ?? {}, edition: game.edition, experimental: game.experimental, viewer: game.viewer,
        disc: game.dump, options,
        status: this.status.get(game.id) ?? { installed: false, playable: false, needsDump: true, keepsRelease: false, saves: 0, missing: [], update: { available: false } },
        discPath: settings.discs[game.id],
        operation: this.operations.get(game.id)?.operation,
        running: this.sessions.has(game.id),
        ...(this.failures.has(game.id) ? { lastExit: this.failures.get(game.id) } : {}),
        ...(this.folders.has(game.id) ? { folder: this.folders.get(game.id) } : {}),
      };
    });
  }

  private enabled(game: GameId) {
    // A choice made with another runtime may not exist in this one.
    const offered = this.listed.find(item => item.id === game)?.options ?? [];
    return (this.options.settings.current().options[game] ?? []).filter(id => offered.some(option => option.id === id)).flatMap(option => ['--option', option]);
  }

  /** Ask the runtime what it offers and what is installed. */
  async refresh() {
    const runtime = this.options.runtime;
    if (!runtime) { this.problem = 'RUNTIME_UNAVAILABLE'; return; }
    try {
      const [listing] = await run(runtime, ['list'], { home: this.options.home() });
      this.listed = ((listing?.games ?? []) as Listed[]).map(game => ({ ...game, options: game.options ?? [] }));
      this.problem = undefined;
    } catch (error) {
      this.problem = error instanceof RuntimeError ? error.code : 'FAILED';
      return;
    }
    const present = new Set(this.listed.map(game => game.id));
    for (const known of [this.status, this.folders, this.failures]) for (const id of known.keys()) if (!present.has(id)) known.delete(id);
    await each(this.listed, 6, async game => {
      try {
        const [answer] = await run(runtime, ['status', '--game', game.id], { home: this.options.home() });
        if (typeof answer.home === 'string') this.folders.set(game.id, answer.home);
        this.status.set(game.id, {
          installed: !!answer.installed, playable: !!answer.playable, needsDump: !!answer.needs_dump,
          keepsRelease: !!answer.keeps_release, saves: Number(answer.saves ?? 0),
          missing: (answer.missing as string[]) ?? [],
          update: (answer.update as { available: boolean; reason?: string }) ?? { available: false },
        });
      } catch { this.status.delete(game.id); }
    });
    this.options.onChange();
  }

  /** A refusal left on screen is not work in progress. */
  busy(game: GameId) {
    const operation = this.operations.get(game);
    return (!!operation && !operation.operation.done) || this.sessions.has(game);
  }

  /** Prepare a game from the disc image that was chosen for it. */
  async prepare(game: GameId) {
    const runtime = this.options.runtime;
    if (!runtime) throw new RuntimeError('RUNTIME_UNAVAILABLE', 'No RetroPrism runtime');
    if (this.busy(game)) throw new RuntimeError('BUSY', 'That game is already busy');
    const disc = this.options.settings.current().discs[game];
    const installed = !!this.status.get(game)?.installed;
    const stop = new AbortController();
    const operation: Operation = { kind: 'prepare', stage: 'verify', progress: 0 };
    this.operations.set(game, { operation, stop });
    this.options.onChange();
    const argv = ['prepare', '--game', game, ...(disc ? ['--dump', disc] : []), ...this.enabled(game)];
    try {
      await run(runtime, argv, {
        home: this.options.home(), signal: stop.signal,
        onLog: line => this.options.onLog?.(game, line),
        onAnswer: answer => this.progress(game, answer),
      });
    } catch (error) {
      const failure = error instanceof RuntimeError ? error : new RuntimeError('FAILED', String(error));
      operation.error = failure.code as Operation['error'];
      operation.detail = failure.message;
      // The refusal stays on screen until it is dismissed, and holds nothing up.
      operation.done = true;
      this.options.onChange();
      await this.refresh();
      throw failure;
    }
    this.operations.delete(game);
    this.history.unshift({ gameId: game, type: installed ? 'update' : 'install', completedAt: Date.now() });
    await this.refresh();
  }

  private progress(game: GameId, answer: Answer) {
    const current = this.operations.get(game);
    if (!current) return;
    if (answer.event === 'stage') {
      // From here on the game itself is ready: only its HD textures are missing.
      if (answer.name === 'bake' && current.operation.stage !== 'bake') void this.refresh();
      current.operation.stage = String(answer.name) as Stage;
      current.operation.progress = Math.round(Number(answer.progress ?? 0) * 1000) / 10;
    } else if (answer.event === 'note') {
      current.operation.note = String(answer.message);
    }
    this.options.onChange();
  }

  cancel(game: GameId) {
    const current = this.operations.get(game);
    if (!current) return false;
    current.stop.abort();
    this.operations.delete(game);
    this.options.onChange();
    return true;
  }

  /** Start a game, or its model viewer, under the native supervisor. */
  async start(game: GameId, what: 'play' | 'view') {
    const runtime = this.options.runtime;
    if (!runtime) throw new RuntimeError('RUNTIME_UNAVAILABLE', 'No RetroPrism runtime');
    if (this.busy(game)) throw new RuntimeError('BUSY', 'That game is already busy');
    const status = this.status.get(game);
    if (!status?.installed) throw new RuntimeError('NOT_PREPARED', 'That game is not prepared yet');
    const python = executable(runtime.python);
    if (!python) throw new RuntimeError('RUNTIME_UNAVAILABLE', 'No Python for the RetroPrism runtime');
    // Without the supervisor a game could outlive the launcher, so say what is wrong.
    try { if (!statSync(this.options.supervisor).isFile()) throw new Error(); }
    catch { throw new RuntimeError('RUNTIME_UNAVAILABLE', `No game supervisor at ${this.options.supervisor}`); }
    const argv = [join(runtime.path, 'runtime', 'cli.py'), what, '--game', game, ...this.enabled(game)];
    const session = startNativeGame(this.options.supervisor, python, runtime.path, argv, this.options.home(),
      { ...runtimeEnvironment(this.options.home()), ...this.options.extra?.() });
    this.failures.delete(game);
    this.sessions.set(game, session);
    this.options.onChange();
    void session.closed.then(exit => {
      if (exit.confirmed && this.sessions.get(game) === session) {
        this.sessions.delete(game);
        // A game that stops by itself with an error must not look like a clean exit.
        if (exit.exitCode && !this.stopping.has(game)) this.failures.set(game, exit.exitCode);
        this.stopping.delete(game);
        this.options.onChange();
        void this.refresh();
      }
    });
    try { await session.started; }
    catch {
      this.sessions.delete(game);
      this.options.onChange();
      throw new RuntimeError('LAUNCH_FAILED', 'The game could not be started');
    }
  }

  async stop(game: GameId) {
    const session = this.sessions.get(game);
    if (!session) return;
    this.stopping.add(game);
    const exit = await session.stop().catch(() => undefined);
    if (!exit?.confirmed) {
      this.stopping.delete(game);
      throw new RuntimeError('BUSY', 'The game is still closing');
    }
  }

  async shutdown() {
    for (const [game] of this.operations) this.cancel(game);
    for (const game of this.sessions.keys()) this.stopping.add(game);
    await Promise.all([...this.sessions.values()].map(session => session.stop().catch(() => undefined)));
    this.sessions.clear();
  }
}

/** Do the same for every item, a few at a time: each one is a program that starts. */
async function each<T>(items: T[], limit: number, work: (item: T) => Promise<void>) {
  const left = [...items];
  await Promise.all(Array.from({ length: Math.min(limit, left.length) }, async () => {
    for (let item = left.shift(); item !== undefined; item = left.shift()) await work(item);
  }));
}

/** An absolute path for a command, because the supervisor never uses a shell. */
export function executable(command: string): string | undefined {
  if (command.includes('/') || command.includes('\\')) return existsSync(command) ? command : undefined;
  const extensions = process.platform === 'win32' ? (process.env.PATHEXT ?? '.EXE').split(';') : [''];
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    for (const extension of extensions) {
      const candidate = join(folder, command + extension.toLowerCase());
      if (folder && existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}
