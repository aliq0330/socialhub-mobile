import { withModuleGate, type FeatureModule } from '@/core/modules';
import { CHAT_MESSAGE_CARD_EXTENSION, type ChatMessageCard } from '@/features/chat/public';

import { GameInviteCard } from './components/GameInviteCard';
import { PopularGamesSection } from './components/PopularGamesSection';
import { manifest } from './manifest';
import { CreateGameRoomScreen as CreateGameRoomScreenBase } from './screens/CreateGameRoomScreen';
import { GameDetailScreen as GameDetailScreenBase } from './screens/GameDetailScreen';
import { GameHistoryScreen as GameHistoryScreenBase } from './screens/GameHistoryScreen';
import { GameRoomScreen as GameRoomScreenBase } from './screens/GameRoomScreen';
import { GamesHomeScreen as GamesHomeScreenBase } from './screens/GamesHomeScreen';
import { LeaderboardScreen as LeaderboardScreenBase } from './screens/LeaderboardScreen';
import { QuickMatchScreen as QuickMatchScreenBase } from './screens/QuickMatchScreen';
import { SubwayLeaderboardScreen as SubwayLeaderboardScreenBase } from './games/subway/screens/SubwayLeaderboardScreen';
import { RacingLeaderboardScreen as RacingLeaderboardScreenBase } from './games/racing/screens/RacingLeaderboardScreen';
import { RacingScreen as RacingScreenBase } from './games/racing/screens/RacingScreen';
import { SubwayGameScreen as SubwayGameScreenBase } from './games/subway/screens/SubwayGameScreen';

const inviteCard: ChatMessageCard = { type: 'game_invite', component: GameInviteCard };

export const gamesModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'games.popular', order: 40, component: PopularGamesSection }],
  },
  // A game room shared in a chat is drawn by this module inside chat's message bubble (chat never imports games).
  extensions: { [CHAT_MESSAGE_CARD_EXTENSION]: [inviteCard] },
};

export const GamesScreen = withModuleGate(manifest.id, GamesHomeScreenBase);
export const GameDetailScreen = withModuleGate(manifest.id, GameDetailScreenBase);
export const CreateGameRoomScreen = withModuleGate(manifest.id, CreateGameRoomScreenBase);
export const GameRoomScreen = withModuleGate(manifest.id, GameRoomScreenBase);
export const QuickMatchScreen = withModuleGate(manifest.id, QuickMatchScreenBase);
export const GameLeaderboardScreen = withModuleGate(manifest.id, LeaderboardScreenBase);
export const GameHistoryScreen = withModuleGate(manifest.id, GameHistoryScreenBase);
export const SubwayGameScreen = withModuleGate(manifest.id, SubwayGameScreenBase);
export const SubwayLeaderboardScreen = withModuleGate(manifest.id, SubwayLeaderboardScreenBase);
export const RacingLeaderboardScreen = withModuleGate(manifest.id, RacingLeaderboardScreenBase);
export const RacingScreen = withModuleGate(manifest.id, RacingScreenBase);
export { useGameCatalog } from './hooks/gameQueries';
// The virtual venue (world module) shows a venue room's game tables with this panel.
export { VenueGameTables } from './components/VenueGameTables';
export type { CatalogEntry, GameCategory, GameManifest } from './engine/types';
