/** What the interface needs to know, wherever the games come from. */
export type GameId = string;
export type Locale = 'es-419' | 'en';
export type Stage = 'queued' | 'downloading' | 'paused' | 'verifying' | 'installing' | 'waiting' | 'error';
export interface NativeFolderInfo { folder: string; availableBytes: string; }
export interface Game { id: GameId; name: string; displayTitle?: string; series?: string; edition?: string; descriptionKey?: string; /** The game's own words, already in the language in use. */ description?: string; requirementsKey?: string; cover: string; backdrop: string; totalBytes: number; version: string; platforms: string[]; }
export interface Installation { gameId: GameId; version: string; folder: string; }
export interface Operation { id: string; gameId: GameId; type: 'install' | 'update' | 'repair'; stage: Stage; progress: number; downloadedBytes: number; totalBytes: number; speed: number; processedBytes?: number; phaseTotalBytes?: number; indeterminate?: boolean; /** A more precise name for this stage, as a text key. */ stageKey?: string; actions?: ('pause' | 'resume' | 'retry' | 'cancel')[]; error?: string; }
export interface HistoryEntry { gameId: GameId; type: Operation['type'] | 'uninstall'; completedAt: number; }
export interface LibrarySnapshot {
  operationsMode?: 'native' | 'demo';
  localStorageError?: boolean;
  /** The library has not been read yet: an empty one would be a wrong answer. */
  loading?: boolean;
  /** Why there is nothing to show, for an application that can tell: it picks the text. */
  emptyReason?: string;
  nativeFolder?: NativeFolderInfo;
  locale: Locale; platform: 'Windows' | 'Linux'; connected: boolean;
  games: Game[]; installations: Installation[]; operations: Operation[]; history: HistoryEntry[]; running: GameId[]; authorized: GameId[];
  /** Without a bandwidth there is nothing to download, and Settings leaves those sections out. */
  settings: { folder: string; bandwidth?: number; reducedMotion: boolean; };
  launcherUpdate?: 'current' | 'available' | 'downloading' | 'ready'; launcherProgress?: number;
}
