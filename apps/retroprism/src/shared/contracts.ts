import { z } from 'zod';

export const locale = z.enum(['es-419', 'en']);
export type Locale = z.infer<typeof locale>;
/** A profile identifier as the games directory spells it. */
export const gameId = z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-]*$/);
export type GameId = z.infer<typeof gameId>;

export type Stage = 'verify' | 'extract' | 'install' | 'link' | 'bake' | 'done';
export type ErrorCode =
  | 'INVALID_REQUEST' | 'FAILED' | 'BUSY' | 'NOT_FOUND' | 'RUNTIME_UNAVAILABLE'
  | 'NO_DISC' | 'WRONG_DISC' | 'MISSING_DEPENDENCY' | 'NOT_PREPARED' | 'LAUNCH_FAILED' | 'STORAGE';

export interface GameOption { id: string; summary: string; enabled: boolean; requires?: string; }
export interface GameUpdate { available: boolean; reason?: string; }
export interface GameStatus { installed: boolean; playable: boolean; needsDump: boolean; keepsRelease: boolean; saves: number; missing: string[]; update: GameUpdate; }
export interface Operation { kind: 'prepare'; stage: Stage; progress: number; note?: string; error?: ErrorCode; detail?: string; /** A refusal stays on screen until it is dismissed, but holds nothing up. */ done?: boolean; }
export interface Game {
  id: GameId; name: string; edition: string; experimental: boolean; viewer: boolean;
  disc: { extensions: string[]; hint: string; bytes?: number };
  options: GameOption[];
  status: GameStatus;
  /** The disc image this person chose, as they chose it. */
  discPath?: string;
  operation?: Operation;
  running: boolean;
  /** How the last session ended, when it did not end well. */
  lastExit?: number;
}
export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; code: ErrorCode | string; detail?: string };

export interface Snapshot {
  schema: 1;
  locale: Locale;
  platform: 'Linux' | 'Windows';
  /** Where prepared games live. */
  home: string;
  runtime: { path?: string; ready: boolean; problem?: string };
  games: Game[];
  storageError?: boolean;
}

const game = z.object({ gameId }).strict();
export const commandSchemas = {
  snapshot: z.object({}).strict(),
  refresh: z.object({}).strict(),
  chooseDisc: game,
  forgetDisc: game,
  prepare: game,
  cancel: game,
  play: game,
  view: game,
  stop: game,
  option: z.object({ gameId, option: z.string().min(1).max(64), enabled: z.boolean() }).strict(),
  chooseHome: z.object({}).strict(),
  settings: z.object({ locale: locale.optional() }).strict(),
  window: z.object({ action: z.enum(['minimize', 'maximize', 'close', 'quit']) }).strict(),
} as const;
export type Command = keyof typeof commandSchemas;
export type Payload<C extends Command> = z.infer<(typeof commandSchemas)[C]>;
