import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { FIRST_STEPS_EXTENSION, type FirstStep } from '@/core/firstSteps';
import { translate } from '@/core/i18n';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { leftToRight } from '@/core/theme';

import { AvatarStage } from './components/AvatarStage';
import { PublicAvatarSection } from './components/PublicAvatarSection';
import { AvatarCreatorScreen as AvatarCreatorScreenBase } from './creator3d/screens/AvatarCreatorScreen';
import { useMyCreatorAvatar as useMine } from './creator3d/hooks/creatorQueries';
import { installFaceLoader } from './creator3d/services/faceService';
import { manifest } from './manifest';
import { MyPairBadge, PairBadge } from './pair/components/PairBadge';

// Lists show each person's avatar face (shared `Avatar`).
installFaceLoader();

const publicProfileSection: PublicProfileSection = { id: 'avatar.preview', order: 10, area: 'hero', component: withSectionGate(manifest.id, PublicAvatarSection) };
const publicPairBadge: PublicProfileSection = { id: 'avatar.pair', order: 10, area: 'badge', component: withSectionGate(manifest.id, PairBadge) };

/** Whether I have an avatar of my own; null while that is not known. */
function useHasAvatar(): boolean | null {
  const mine = useMine();
  return mine.isSuccess ? mine.data !== null : null;
}
const firstAvatar: FirstStep = { id: 'avatar.first', order: 10, icon: 'shirt', title: () => translate('home.firstSteps.avatar'), text: () => translate('home.firstSteps.avatarText'), useDone: useHasAvatar, open: () => router.push(ROUTES.avatarCreator) };

export const avatarModule: FeatureModule = {
  manifest,
  contributions: {
    profileHero: [{ id: 'avatar.stage', order: 0, component: withSectionGate(manifest.id, AvatarStage) }],
    profileBadges: [{ id: 'avatar.pair', order: 0, component: withSectionGate(manifest.id, MyPairBadge) }],
  },
  extensions: { [FIRST_STEPS_EXTENSION]: [firstAvatar], [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection, publicPairBadge] },
};

// For route files (which import through `@/features`) and other modules.
export { useAvatarOnboardingRedirect } from './hooks/useAvatarOnboarding';
export const AvatarCreatorScreen = withModuleGate(manifest.id, leftToRight(AvatarCreatorScreenBase));
export { AvatarHomeRedirect } from './components/AvatarHomeRedirect';
// The 3D avatar for other modules (the 3D rooms draw every player with it).
export { STAFF_FILE } from './creator3d/runtime/avatarAssets';
export { createAvatarRig, createRigFor, rigKeyOf, rigKeyOfRig, type AvatarRig as CreatorAvatarRig } from './creator3d/runtime/avatarRig';
export { createBust, type AvatarBust } from './creator3d/runtime/bust';
export { demoCreatorConfig } from './creator3d/demo';
export { createFigure, edgeOf, figureInSteps, figureOf, type Figure, type FigureOptions } from './creator3d/figure/figure';
export { thinIndex } from './creator3d/figure/thin';
export { avatarStudio } from './creator3d/runtime/studioShade';
export { posePicture } from './creator3d/poses';
export { clipLabel } from './creator3d/labels';
export { crewCreatorConfig } from './creator3d/crew';
export { useCreatorAvatarOf, useMyCreatorAvatar } from './creator3d/hooks/creatorQueries';
