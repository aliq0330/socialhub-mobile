import type { FeatureModule } from '@/core/modules';

import { AvatarSection } from './components/AvatarSection';
import { manifest } from './manifest';

export const avatarModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'avatar.card', order: 10, component: AvatarSection }],
  },
};

export { useAvatarLoadout } from './hooks/useAvatarLoadout';
export type { AvatarLoadout } from './types';
