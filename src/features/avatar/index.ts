import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import type { FeatureModule } from '@/core/modules';

import { AvatarSection } from './components/AvatarSection';
import { PublicAvatarSection } from './components/PublicAvatarSection';
import { manifest } from './manifest';

const publicProfileSection: PublicProfileSection = { id: 'avatar.preview', order: 10, component: PublicAvatarSection };

export const avatarModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'avatar.card', order: 10, component: AvatarSection }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection] },
};

// For route files (which import through `@/features`) and other modules.
export { useAvatarOnboardingRedirect } from './hooks/useAvatarOnboarding';
export { AvatarCreatorScreen } from './creator3d/screens/AvatarCreatorScreen';
export { AvatarHomeRedirect } from './components/AvatarHomeRedirect';
// The 3D avatar for other modules (the 3D rooms draw every player with it).
export { createAvatarRig, type AvatarRig as CreatorAvatarRig } from './creator3d/runtime/avatarRig';
export { demoCreatorConfig } from './creator3d/demo';
export { useCreatorAvatarOf, useMyCreatorAvatar } from './creator3d/hooks/creatorQueries';
