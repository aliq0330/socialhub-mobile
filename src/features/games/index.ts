import { withModuleGate, type FeatureModule } from '@/core/modules';

import { PopularGamesSection } from './components/PopularGamesSection';
import { manifest } from './manifest';
import { GamesScreen as GamesScreenBase } from './screens/GamesScreen';

export const gamesModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'games.popular', order: 40, component: PopularGamesSection }],
  },
};

export const GamesScreen = withModuleGate(manifest.id, GamesScreenBase);
export { usePopularGames } from './hooks/useGames';
export type { Game, GameGenre } from './types';
