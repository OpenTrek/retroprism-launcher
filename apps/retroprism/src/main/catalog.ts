import type { Catalog as Shown, CatalogEntry, ErrorCode, GameId } from '../shared/contracts';
import { run, RuntimeError, type RuntimeLocation } from './runtime';

export interface CatalogOptions {
  runtime?: RuntimeLocation;
  home: () => string;
  /** Extra variables only the catalog needs, such as the proxy of this network. */
  environment: () => Record<string, string>;
  /** The games that are here changed. */
  onGames: () => Promise<void>;
  /** The list itself changed. */
  onList: () => void;
  onChange: () => void;
  onLog?: (game: string, line: string) => void;
}

/**
 * The games that can be added. It reads what the runtime remembers, and uses
 * the network only when someone asks to refresh it or to add a game.
 */
export class Catalog {
  private listed: CatalogEntry[] = [];
  private work = new Map<GameId, { stage: string; progress?: number; stop: AbortController }>();
  private failures = new Map<GameId, ErrorCode>();
  private refreshing?: AbortController;
  private refreshed?: number;
  private error?: ErrorCode;
  /** Moves when the list does, so the interface knows when to ask for it again. */
  private revision = 0;

  constructor(private readonly options: CatalogOptions) {}

  entries() { return this.listed; }
  get busy() { return !!this.work.size || !!this.refreshing; }
  working(game: GameId) { return this.work.has(game); }

  state(): Shown {
    return {
      revision: this.revision, refreshed: this.refreshed, refreshing: !!this.refreshing, error: this.error,
      work: Object.fromEntries([...this.work].map(([id, { stage, progress }]) => [id, { stage, ...(progress === undefined ? {} : { progress }) }])),
      failures: Object.fromEntries(this.failures),
    };
  }

  private ask(argv: string[], signal?: AbortSignal, onAnswer?: Parameters<typeof run>[2]['onAnswer']) {
    if (!this.options.runtime) throw new RuntimeError('RUNTIME_UNAVAILABLE', 'No RetroPrism runtime');
    return run(this.options.runtime, argv, {
      home: this.options.home(), environment: this.options.environment(), signal, onAnswer,
      onLog: line => this.options.onLog?.('catalog', line),
    });
  }

  private async read(argv: string[], signal?: AbortSignal) {
    const answers = await this.ask(argv, signal);
    const answer = answers.find(item => item.event === 'catalog');
    this.listed = (answer?.games ?? []) as CatalogEntry[];
    this.refreshed = typeof answer?.refreshed === 'number' ? answer.refreshed : undefined;
    this.revision++;
    this.options.onList();
  }

  /** What is remembered from last time, without a connection. */
  async load() {
    if (!this.options.runtime) return;
    try { await this.read(['catalog']); }
    catch { this.listed = []; this.revision++; this.options.onList(); }
    this.options.onChange();
  }

  async refresh() {
    if (this.busy) throw new RuntimeError('BUSY', 'The catalog is busy');
    const stop = this.refreshing = new AbortController();
    this.error = undefined; this.failures.clear();
    this.options.onChange();
    try { await this.read(['catalog', '--refresh'], stop.signal); }
    catch (error) { if (!stop.signal.aborted) this.error = codeOf(error); }
    finally { this.refreshing = undefined; this.options.onChange(); }
  }

  /** Add a game, bring it up to date, or take it away. */
  async change(what: 'install' | 'remove', game: GameId) {
    if (this.work.has(game) || this.refreshing) throw new RuntimeError('BUSY', 'That game is already busy');
    const entry = { stage: what === 'remove' ? 'remove' : 'wait', progress: undefined as number | undefined, stop: new AbortController() };
    this.work.set(game, entry); this.failures.delete(game);
    this.options.onChange();
    try {
      await this.ask([what, '--game', game], entry.stop.signal, answer => {
        if (answer.event !== 'stage') return;
        entry.stage = String(answer.name);
        entry.progress = typeof answer.progress === 'number' ? Math.round(answer.progress * 1000) / 10 : undefined;
        this.options.onChange();
      });
      await this.options.onGames();
    } catch (error) {
      if (!entry.stop.signal.aborted) this.failures.set(game, codeOf(error));
    } finally {
      this.work.delete(game);
      await this.load();
    }
  }

  cancel(game: GameId) { this.work.get(game)?.stop.abort(); }

  shutdown() {
    this.refreshing?.abort();
    for (const { stop } of this.work.values()) stop.abort();
  }
}

const codeOf = (error: unknown) => (error instanceof RuntimeError ? error.code : 'FAILED') as ErrorCode;
