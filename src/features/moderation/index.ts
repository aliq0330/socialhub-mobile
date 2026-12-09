import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const moderationModule: FeatureModule = { manifest };

export type { ModerationService } from './services/moderationService';
export type { Report, ReportReason, ReportTargetKind } from './types';
