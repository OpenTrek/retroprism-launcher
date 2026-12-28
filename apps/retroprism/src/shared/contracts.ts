import { z } from 'zod';
import type { LibrarySnapshot } from '@retroprism/launcher-core/renderer';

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
/** A game as the runtime describes it, with what this launcher knows about it. */
export interface RuntimeGame {
  id: GameId; name: string; title?: string; series?: string; edition: string; experimental: boolean; viewer: boolean;
  disc: { extensions: string[]; hint: string; bytes?: number };
  options: GameOption[];
  status: GameStatus;
  /** The disc image this person chose, as they chose it. */
  discPath?: string;
  operation?: Operation;
  art: { cover?: string; backdrop?: string };
  running: boolean;
  /** How the last session ended, when it did not end well. */
  lastExit?: number;
  /** Where this game is prepared, once it is. */
  folder?: string;
}
export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; code: ErrorCode | string; detail?: string };

/** The shared interface's snapshot, plus what a disc-based game needs. */
export interface Snapshot extends LibrarySnapshot {
  runtime: { path?: string; ready: boolean };
  details: Record<GameId, Pick<RuntimeGame, 'disc' | 'discPath' | 'options' | 'status' | 'viewer' | 'experimental' | 'lastExit'>>;
}

const game = z.object({ gameId }).strict();
export const commandSchemas = {
  snapshot: z.object({}).strict(),
  refresh: z.object({}).strict(),
  chooseDisc: game,
  forgetDisc: game,
  /** The shared interface's names: here, installing is preparing from a disc. */
  download: z.object({ gameId, type: z.enum(['install', 'update', 'repair']) }).strict(),
  repair: game,
  retry: game,
  cancel: game,
  play: game,
  view: game,
  stop: game,
  openFolder: game,
  option: z.object({ gameId, option: z.string().min(1).max(64), enabled: z.boolean() }).strict(),
  selectFolder: z.object({}).strict(),
  folderSpace: z.object({}).strict(),
  settings: z.object({ locale: locale.optional(), reducedMotion: z.boolean().optional() }).strict(),
  window: z.object({ action: z.enum(['minimize', 'maximize', 'close', 'quit']) }).strict(),
} as const;
export type Command = keyof typeof commandSchemas;
export type Payload<C extends Command> = z.infer<(typeof commandSchemas)[C]>;
