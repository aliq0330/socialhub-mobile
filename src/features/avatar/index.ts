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

// Screens and the editor, for route files (which import through `@/features`).
export { AvatarEditorProvider } from './hooks/AvatarEditorContext';
export { useAvatarOnboarding, useAvatarOnboardingRedirect } from './hooks/useAvatarOnboarding';
export { useAvatarOf, useMyAvatar } from './hooks/avatarQueries';
export { AvatarView } from './rendering/AvatarView';
export { AvatarCreatorScreen } from './creator3d/screens/AvatarCreatorScreen';
// The 3D avatar for other modules (the 3D rooms draw every player with it).
export { createAvatarRig, type AvatarRig as CreatorAvatarRig } from './creator3d/runtime/avatarRig';
export { demoCreatorConfig } from './creator3d/demo';
export { useCreatorAvatarOf, useMyCreatorAvatar } from './creator3d/hooks/creatorQueries';
export { AvatarBodyScreen } from './screens/BodyScreen';
export { AvatarColorsScreen } from './screens/ColorsScreen';
export { AvatarEditScreen } from './screens/EditScreen';
export { AvatarFaceScreen } from './screens/FaceScreen';
export { AvatarLooksScreen } from './screens/LooksScreen';
export { AvatarPreviewScreen } from './screens/PreviewScreen';
export { AvatarSaveScreen } from './screens/SaveScreen';
export { AvatarStartScreen } from './screens/StartScreen';
export { AvatarTypeScreen } from './screens/TypeScreen';
export { AvatarWardrobeScreen } from './screens/WardrobeScreen';
export type { AvatarConfig, SavedLook, StoredAvatar } from './domain/types';
