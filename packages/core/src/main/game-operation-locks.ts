export class GameBusyError extends Error {}
/** Shared by install/update/repair/uninstall and the lifetime of a launched game. */
export class GameOperationLocks {
  private active = new Map<string, string>();
  private listeners = new Set<() => void>();
  subscribe(listener: () => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private emit() { for (const listener of this.listeners) { try { listener(); } catch { /* Observers cannot invalidate a lock. */ } } }
  kind(gameId: string) { return this.active.get(gameId); }
  acquire(gameId: string, kind: string) {
    if (this.active.has(gameId)) throw new GameBusyError('Another operation or game process is active');
    this.active.set(gameId, kind);
    this.emit();
    let released = false;
    return () => { if (!released) { released = true; this.active.delete(gameId); this.emit(); } };
  }
}
