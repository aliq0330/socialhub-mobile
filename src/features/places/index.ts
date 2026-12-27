import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { WORLD_PLACES_EXTENSION, type WorldPlace } from '@/features/world';

import { useCinemaPlace } from './components/cinemaPlace';
import { useClubPlace } from './components/clubPlace';
import { MyCoupleSection, PublicCoupleSection, WeddingHallCard } from './components/CoupleSections';
import { tablesPlace } from './components/tablesPlace';
import { useWeddingPlace } from './components/weddingPlace';
import { manifest } from './manifest';
import { WeddingScreen as WeddingScreenBase } from './screens/WeddingScreen';

const venues: WorldPlace[] = [
  { venueId: 'cafe', usePlace: tablesPlace('cafe') },
  { venueId: 'game-arcade', usePlace: tablesPlace('game-arcade') },
  { venueId: 'nightclub', usePlace: useClubPlace },
  { venueId: 'cinema-hall', usePlace: useCinemaPlace },
  { venueId: 'wedding-registry-office', usePlace: useWeddingPlace, Card: withSectionGate(manifest.id, WeddingHallCard) },
];

const couple: PublicProfileSection = { id: 'places.couple', order: 5, component: withSectionGate(manifest.id, PublicCoupleSection) };

export const placesModule: FeatureModule = {
  manifest,
  contributions: { profileSections: [{ id: 'places.my-couple', order: 4, component: withSectionGate(manifest.id, MyCoupleSection) }] },
  extensions: { [WORLD_PLACES_EXTENSION]: venues, [PUBLIC_PROFILE_EXTENSION]: [couple] },
};

export const WeddingScreen = withModuleGate(manifest.id, WeddingScreenBase);
