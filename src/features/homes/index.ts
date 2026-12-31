import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { leftToRight } from '@/core/theme';
import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { WORLD_STAGES_EXTENSION, type WorldStage } from '@/features/world';

import { MyHomeSection } from './components/MyHomeSection';
import { OpenHomesSection } from './components/OpenHomesSection';
import { VisitSection } from './components/VisitSection';
import { manifest } from './manifest';
import { HomeEditorScreen as HomeEditorScreenBase } from './screens/HomeEditorScreen';
import { MyHomeScreen as MyHomeScreenBase } from './screens/MyHomeScreen';
import { homeStage } from './visit/stage';

const visit: PublicProfileSection = { id: 'homes.visit', order: 25, component: withSectionGate(manifest.id, VisitSection) };
const stages: WorldStage[] = [homeStage];

export const homesModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'homes.open', order: 12, later: true, component: withSectionGate(manifest.id, OpenHomesSection) }],
    profileSections: [{ id: 'homes.mine', order: 8, component: withSectionGate(manifest.id, MyHomeSection) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [visit], [WORLD_STAGES_EXTENSION]: stages },
};

// For the world map: go into a home, knock at its door, answer a knock, and how my own home looks from far away.
export { KnockCard } from './components/KnockCard';
export { useDoor } from './hooks/useKnock';
export { useMyMini } from './hooks/useMyMini';
export { useVisit } from './hooks/useVisit';

export const MyHomeScreen = withModuleGate(manifest.id, MyHomeScreenBase);
export const HomeEditorScreen = withModuleGate(manifest.id, leftToRight(HomeEditorScreenBase));
