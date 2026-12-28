import { z } from 'zod';
import { LocalDocument } from '@retroprism/launcher-core';
import { gameId, locale } from '../shared/contracts';

export const settingsSchema = z.object({
  schema: z.literal(1),
  locale: locale.optional(),
  reducedMotion: z.boolean().optional(),
  /** Where prepared games are kept, when it is not the default folder. */
  home: z.string().min(1).max(4096).optional(),
  /** The disc image chosen for each game, as the person chose it. */
  discs: z.record(gameId, z.string().min(1).max(4096)),
  /** The options turned on for each game. */
  options: z.record(gameId, z.array(z.string().min(1).max(64)).max(32)),
}).strict();
export type Settings = z.infer<typeof settingsSchema>;

export const emptySettings: Settings = { schema: 1, discs: {}, options: {} };

/** Remembered choices. A failure to store them never stops the launcher. */
export class SettingsStore {
  private document?: LocalDocument<Settings>;
  private value: Settings = emptySettings;
  failed = false;

  constructor(root: string) {
    try {
      this.document = new LocalDocument(root, 'settings.v1.json', settingsSchema, 256 * 1024);
      this.value = this.document.read() ?? emptySettings;
    } catch { this.failed = true; }
  }

  current(): Settings { return this.value; }

  update(change: (settings: Settings) => Settings) {
    this.value = settingsSchema.parse(change(this.value));
    try { this.document?.write(this.value); } catch { this.failed = true; }
    return this.value;
  }
}
