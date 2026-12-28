import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const voiceModule: FeatureModule = { manifest };

export { VoiceDock, type VoiceFace } from './live/VoiceDock';
