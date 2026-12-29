import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { CHAT_MESSAGE_CARD_EXTENSION, CHAT_PERSON_EXTENSION, CHAT_SHARE_CARD_EXTENSION, type ChatMessageCard, type ChatPersonSection, type ChatShareCard } from '@/features/chat/public';

import { withGameGate } from './hooks/offered';
import { BondCard, ProfileBond } from './components/BondCard';
import { GameInviteCard } from './components/GameInviteCard';
import { InviteBanner } from './components/InviteBanner';
import { PopularGamesSection } from './components/PopularGamesSection';
import { SharedResultCard } from './components/SharedResultCard';
import { racingClient, subwayClient } from './games/clients';
import { manifest } from './manifest';
import { CreateGameRoomScreen as CreateGameRoomScreenBase } from './screens/CreateGameRoomScreen';
import { GameDetailScreen as GameDetailScreenBase } from './screens/GameDetailScreen';
import { GameGroupScreen as GameGroupScreenBase } from './screens/GameGroupScreen';
import { GameHistoryScreen as GameHistoryScreenBase } from './screens/GameHistoryScreen';
import { GameResultScreen as GameResultScreenBase } from './screens/GameResultScreen';
import { GameRoomScreen as GameRoomScreenBase } from './screens/GameRoomScreen';
import { GamesHomeScreen as GamesHomeScreenBase } from './screens/GamesHomeScreen';
import { LeaderboardScreen as LeaderboardScreenBase } from './screens/LeaderboardScreen';
import { TogetherScreen as TogetherScreenBase } from './screens/TogetherScreen';
import { QuickMatchScreen as QuickMatchScreenBase } from './screens/QuickMatchScreen';
import { FittingRoomScreen as FittingRoomScreenBase } from './shop/fitting/FittingRoomScreen';
import { GameShopScreen as GameShopScreenBase } from './shop/GameShopScreen';
import { ShopHubScreen as ShopHubScreenBase } from './shop/ShopHubScreen';
import { PracticeScreen as PracticeScreenBase } from './solo/PracticeScreen';
import { SoloGamesScreen as SoloGamesScreenBase } from './solo/SoloGamesScreen';

const profileBond: PublicProfileSection = { id: 'games.bond', order: 5, component: withSectionGate(manifest.id, ProfileBond) };
const chatBond: ChatPersonSection = { id: 'games.bond', order: 10, component: withSectionGate(manifest.id, BondCard) };
const inviteCard: ChatMessageCard = { type: 'game_invite', component: GameInviteCard };
const sharedResult: ChatShareCard<'game'> = { kind: 'game', component: SharedResultCard };

export const gamesModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'games.invite', order: 3, component: withSectionGate(manifest.id, InviteBanner) }, { id: 'games.popular', order: 9, component: PopularGamesSection }],
  },
  // A game room shared in a chat is drawn by this module inside chat's message bubble (chat never imports games).
  extensions: { [CHAT_MESSAGE_CARD_EXTENSION]: [inviteCard], [CHAT_PERSON_EXTENSION]: [chatBond], [CHAT_SHARE_CARD_EXTENSION]: [sharedResult], [PUBLIC_PROFILE_EXTENSION]: [profileBond] },
};

export const PracticeScreen = withModuleGate(manifest.id, withGameGate(PracticeScreenBase));
export const SoloGamesScreen = withModuleGate(manifest.id, SoloGamesScreenBase);
export const GamesScreen = withModuleGate(manifest.id, GamesHomeScreenBase);
export const GameDetailScreen = withModuleGate(manifest.id, withGameGate(GameDetailScreenBase));
export const CreateGameRoomScreen = withModuleGate(manifest.id, withGameGate(CreateGameRoomScreenBase));
export const GameRoomScreen = withModuleGate(manifest.id, GameRoomScreenBase);
export const QuickMatchScreen = withModuleGate(manifest.id, withGameGate(QuickMatchScreenBase));
export const GameLeaderboardScreen = withModuleGate(manifest.id, LeaderboardScreenBase);
export const GameGroupScreen = withModuleGate(manifest.id, GameGroupScreenBase);
export const GameHistoryScreen = withModuleGate(manifest.id, GameHistoryScreenBase);
export const FittingRoomScreen = withModuleGate(manifest.id, withGameGate(FittingRoomScreenBase));
export const GameShopScreen = withModuleGate(manifest.id, withGameGate(GameShopScreenBase));
export const ShopHubScreen = withModuleGate(manifest.id, ShopHubScreenBase);
export const TogetherScreen = withModuleGate(manifest.id, TogetherScreenBase);
export const GameResultScreen = withModuleGate(manifest.id, GameResultScreenBase);
export const SubwayGameScreen = withModuleGate(manifest.id, subwayClient.screens.play);
export const SubwayLeaderboardScreen = withModuleGate(manifest.id, subwayClient.screens.leaderboard);
export const RacingLeaderboardScreen = withModuleGate(manifest.id, racingClient.screens.leaderboard);
export const RacingScreen = withModuleGate(manifest.id, racingClient.screens.play);
export { GameThumb } from './components/Covers';
export { useGameCatalog } from './hooks/gameQueries';
// The virtual venue (world module) shows a venue room's game tables with this panel.
export { VenueGameTables } from './components/VenueGameTables';
// Okey is its own module; its store is one of the games' stores.
export { ShopEntry } from './shop/ShopEntry';
// ... and its chips are the same chips (docs/GAME-CHIPS.md).
export { ChipPile } from './chips/ChipCoin';
export { ChipResult } from './chips/ChipResult';
export { ChipsCard } from './chips/ChipsCard';
export { StakeTag, useStakeRank } from './chips/StakeBanner';
export { TablePicker } from './chips/TablePicker';
export { useChips, useTableChoice } from './chips/useChips';
export { chipPrizes } from './chips/engine';
// ... and its 3D table follows the same picture settings and the same rules for old phones (docs/GAME-PERFORMANCE.md).
export { PictureRow, usePictureOptions } from './kit/PictureSheet';
export { useOptionsRead } from './kit/useGameOptions';
export { frameGap, surfaceOf } from './kit/options';
export { bufferOf, pictureCost, screenQueueOf } from './kit/stage/frameCost';
export { fitScale, tooEarly } from './kit/stage/pace';
export { plainScene } from './kit/stage/plain';
export { planName, planOf, shareOf } from './kit/stage/plan';
export { createRelief, easedShare } from './kit/stage/relief';
export type { CatalogEntry, GameCategory, GameManifest } from './engine/types';
/** The voice of my group over the whole app. */
export { CrewRuntime } from './crew/CrewRuntime';
