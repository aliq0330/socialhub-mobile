import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { AvatarStage } from './components/AvatarStage';
import { PublicAvatarSection } from './components/PublicAvatarSection';
import { AvatarCreatorScreen as AvatarCreatorScreenBase } from './creator3d/screens/AvatarCreatorScreen';
import { installFaceLoader } from './creator3d/services/faceService';
import { manifest } from './manifest';
import { MyPairBadge, PairBadge } from './pair/components/PairBadge';

// Lists show each person's avatar face (shared `Avatar`).
installFaceLoader();

const publicProfileSection: PublicProfileSection = { id: 'avatar.preview', order: 10, area: 'hero', component: withSectionGate(manifest.id, PublicAvatarSection) };
const publicPairBadge: PublicProfileSection = { id: 'avatar.pair', order: 10, area: 'badge', component: withSectionGate(manifest.id, PairBadge) };

export const avatarModule: FeatureModule = {
  manifest,
  contributions: {
    profileHero: [{ id: 'avatar.stage', order: 0, component: withSectionGate(manifest.id, AvatarStage) }],
    profileBadges: [{ id: 'avatar.pair', order: 0, component: withSectionGate(manifest.id, MyPairBadge) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection, publicPairBadge] },
};

// For route files (which import through `@/features`) and other modules.
export { useAvatarOnboardingRedirect } from './hooks/useAvatarOnboarding';
export const AvatarCreatorScreen = withModuleGate(manifest.id, AvatarCreatorScreenBase);
export { AvatarHomeRedirect } from './components/AvatarHomeRedirect';
// The 3D avatar for other modules (the 3D rooms draw every player with it).
export { STAFF_FILE } from './creator3d/runtime/avatarAssets';
export { createAvatarRig, createRigFor, rigKeyOf, rigKeyOfRig, type AvatarRig as CreatorAvatarRig } from './creator3d/runtime/avatarRig';
export { demoCreatorConfig } from './creator3d/demo';
export { posePicture } from './creator3d/poses';
export { clipLabel } from './creator3d/labels';
export { crewCreatorConfig } from './creator3d/crew';
export { useCreatorAvatarOf, useMyCreatorAvatar } from './creator3d/hooks/creatorQueries';
