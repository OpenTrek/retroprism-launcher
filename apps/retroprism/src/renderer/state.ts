import { useLauncher as useShared } from '@retroprism/launcher-core/renderer';
import type { Bridge } from '@retroprism/launcher-core/shared';
import type { Snapshot } from '../shared/contracts';

declare global { interface Window { retroprism: Bridge<Snapshot>; } }
export const useLauncher = () => useShared<Snapshot>();
