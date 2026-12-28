/** What crosses the preload bridge. An application brings its own commands and snapshot. */
export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; code: string; detail?: string };

export interface Bridge<Snapshot> {
  /** Ask the main process to do something. The answer is always a reply, never a thrown error. */
  invoke<T = Snapshot>(command: string, payload?: unknown): Promise<Reply<T>>;
  /** Watch the state the main process publishes. Returns the way to stop watching. */
  subscribe(listener: (snapshot: Snapshot) => void): () => void;
}

export const BRIDGE_CHANNEL = 'launcher:command';
export const STATE_CHANNEL = 'launcher:state';
