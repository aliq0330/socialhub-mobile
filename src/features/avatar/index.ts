import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { AvatarSection } from './components/AvatarSection';
import { PublicAvatarSection } from './components/PublicAvatarSection';
import { AvatarCreatorScreen as AvatarCreatorScreenBase } from './creator3d/screens/AvatarCreatorScreen';
import { manifest } from './manifest';

const publicProfileSection: PublicProfileSection = { id: 'avatar.preview', order: 10, component: withSectionGate(manifest.id, PublicAvatarSection) };

export const avatarModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'avatar.card', order: 10, component: withSectionGate(manifest.id, AvatarSection) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection] },
};

// For route files (which import through `@/features`) and other modules.
export { useAvatarOnboardingRedirect } from './hooks/useAvatarOnboarding';
export const AvatarCreatorScreen = withModuleGate(manifest.id, AvatarCreatorScreenBase);
export { AvatarHomeRedirect } from './components/AvatarHomeRedirect';
// The 3D avatar for other modules (the 3D rooms draw every player with it).
export { createAvatarRig, type AvatarRig as CreatorAvatarRig } from './creator3d/runtime/avatarRig';
export { createRigFor, rigKeyOf, rigKeyOfRig } from './creator3d/runtime/rigFactory';
export { demoCreatorConfig } from './creator3d/demo';
export { useCreatorAvatarOf, useMyCreatorAvatar } from './creator3d/hooks/creatorQueries';
