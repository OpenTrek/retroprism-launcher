import { createLauncher, createTranslator } from '@retroprism/launcher-core/renderer';
import type { Bridge } from '@retroprism/launcher-core/shared';
import type { Snapshot } from '../shared/contracts';
import es from './locales/es-419.json';
import en from './locales/en.json';

declare global { interface Window { retroprism: Bridge<Snapshot>; } }

const translate = createTranslator({ 'es-419': es, en }, 'es-419');

export const { LauncherProvider, useLauncher } = createLauncher<Snapshot>({
  bridge: () => window.retroprism,
  translate,
  localeOf: snapshot => snapshot?.locale ?? 'es-419',
  isSnapshot: value => !!value && typeof value === 'object' && (value as Snapshot).schema === 1,
});
