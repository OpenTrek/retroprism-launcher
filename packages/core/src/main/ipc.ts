import { ipcMain, type BrowserWindow } from 'electron';
import { BRIDGE_CHANNEL, STATE_CHANNEL, type Reply } from '../shared/bridge.js';

/** Whatever validates a command's payload: a zod schema satisfies this. */
export interface PayloadShape { safeParse(value: unknown): { success: boolean; data?: unknown }; }

export interface CommandService<Snapshot> {
  window: BrowserWindow;
  /** Every command the interface may send, and the shape of its payload. */
  schemas: Readonly<Record<string, PayloadShape>>;
  /** Answer a command whose payload already matched its shape. */
  handle(command: string, payload: unknown): Promise<Reply<Snapshot | unknown>> | Reply<Snapshot | unknown>;
}

/**
 * Accept commands from this window's main frame only, from the list the
 * application declared, and only with a payload of the declared shape.
 */
export function serveCommands<Snapshot>({ window, schemas, handle }: CommandService<Snapshot>) {
  ipcMain.handle(BRIDGE_CHANNEL, async (event, command: unknown, payload: unknown) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) return { ok: false, code: 'INVALID_REQUEST' };
    if (typeof command !== 'string' || !Object.hasOwn(schemas, command)) return { ok: false, code: 'INVALID_REQUEST' };
    const parsed = schemas[command].safeParse(payload ?? {});
    if (!parsed.success) return { ok: false, code: 'INVALID_REQUEST' };
    try { return await handle(command, parsed.data); }
    catch { return { ok: false, code: 'FAILED' }; }
  });
}

/**
 * Publishes state to the interface, at most once every few frames: a download
 * that moves every millisecond must not keep the renderer busy redrawing.
 */
export class StatePublisher<Snapshot> {
  private pending: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly window: () => BrowserWindow | undefined, private readonly snapshot: () => Snapshot, private readonly everyMs = 75) {}

  send() {
    const window = this.window();
    if (!window || window.isDestroyed() || this.pending) return;
    this.pending = setTimeout(() => {
      this.pending = undefined;
      const current = this.window();
      if (current && !current.isDestroyed()) current.webContents.send(STATE_CHANNEL, this.snapshot());
    }, this.everyMs);
    this.pending.unref?.();
  }

  stop() { if (this.pending) clearTimeout(this.pending); this.pending = undefined; }
}
