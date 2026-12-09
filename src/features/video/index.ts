import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const videoModule: FeatureModule = { manifest };

export type { VideoCallSession, VideoTransport } from './types';
