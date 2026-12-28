import { exposeBridge } from '@retroprism/launcher-core/preload';
import type { Snapshot } from '../shared/contracts';

exposeBridge<Snapshot>('retroprism');
