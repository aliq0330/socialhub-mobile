import type { FeatureModule } from '@/core/modules';
import { WORLD_PLACES_EXTENSION, type WorldPlace } from '@/features/world';

import { useCinemaPlace } from './components/cinemaPlace';
import { useClubPlace } from './components/clubPlace';
import { tablesPlace } from './components/tablesPlace';
import { manifest } from './manifest';

const venues: WorldPlace[] = [
  { venueId: 'cafe', usePlace: tablesPlace('cafe') },
  { venueId: 'game-arcade', usePlace: tablesPlace('game-arcade') },
  { venueId: 'nightclub', usePlace: useClubPlace },
  { venueId: 'cinema-hall', usePlace: useCinemaPlace },
];

export const placesModule: FeatureModule = { manifest, extensions: { [WORLD_PLACES_EXTENSION]: venues } };
