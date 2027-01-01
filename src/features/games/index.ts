import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { CHAT_ATTACHED_CARD_EXTENSION, CHAT_MESSAGE_CARD_EXTENSION, CHAT_PANEL_EXTENSION, CHAT_PERSON_EXTENSION, CHAT_SHARE_CARD_EXTENSION, type ChatAttachedCard, type ChatMessageCard, type ChatPanel, type ChatPersonSection, type ChatShareCard } from '@/features/chat/public';

import { FEATURE_PARTS_EXTENSION, type FeatureParts } from '@/features/moderation/public';

import { withGameGate, withThisGame } from './hooks/offered';
import { router } from 'expo-router';
import { ROUTES } from '@/core/config';
import { FIRST_STEPS_EXTENSION, type FirstStep } from '@/core/firstSteps';
import { translate } from '@/core/i18n';
import { useHasPlayed, withPlayed } from './hooks/played';
import { ChatGameCard } from './chat/components/ChatGameCard';
import { GamesPanel } from './chat/components/GamesPanel';
import { PadIcon } from './chat/components/PadIcon';
import { ChatGameScreen as ChatGameScreenBase } from './chat/screens/ChatGameScreen';
import { BondCard, ProfileBond } from './components/BondCard';
import { GameInviteCard } from './components/GameInviteCard';
import { InviteBanner } from './components/InviteBanner';
import { PopularGamesSection } from './components/PopularGamesSection';
import { SharedResultCard } from './components/SharedResultCard';
import { GameStatsOfScreen as GameStatsOfScreenBase } from './stats/GameStatsOfScreen';
import { GameStatsScreen as GameStatsScreenBase } from './stats/GameStatsScreen';
import { ProfileStats, StatsRow } from './stats/parts';
import { racingClient, subwayClient } from './games/clients';
import { QuestionReports } from './components/QuestionReports';
import { GameThumb } from './components/Covers';
import { GAME_MANIFESTS } from './engine/catalog';
import { shelved } from './engine/shelves';
import { SHELF_LABEL, gameName } from './labels';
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
import { BagProfileScreen as BagProfileScreenBase } from './shop/BagProfileScreen';
import { BagHubScreen as BagHubScreenBase, BagRow, ShopHubScreen as ShopHubScreenBase } from './shop/ShopHubScreen';
import { PracticeScreen as PracticeScreenBase } from './solo/PracticeScreen';
import { SoloGamesScreen as SoloGamesScreenBase } from './solo/SoloGamesScreen';

const profileBond: PublicProfileSection = { id: 'games.bond', order: 5, component: withSectionGate(manifest.id, ProfileBond) };
const profileStats: PublicProfileSection = { id: 'games.stats', order: 50, component: withSectionGate(manifest.id, ProfileStats) };
const chatBond: ChatPersonSection = { id: 'games.bond', order: 10, component: withSectionGate(manifest.id, BondCard) };
const inviteCard: ChatMessageCard = { type: 'game_invite', component: GameInviteCard };
const sharedResult: ChatShareCard<'game'> = { kind: 'game', component: SharedResultCard };

/** The games of a chat (docs/CHAT-GAMES.md): the pad beside the message box, and the cards. */
const chatPanel: ChatPanel = { id: 'games', order: 10, label: () => translate('games.inChat.title'), Icon: PadIcon, Panel: GamesPanel, open: (c) => ({ ground: c.gamePad.open, ring: c.primaryInk }) };
const chatGameCard: ChatAttachedCard = { kind: 'game', component: ChatGameCard };

// The staff panel opens and closes every game on its own (`/admin/games`).
const switches: FeatureParts = {
  module: manifest.id,
  groups: () => shelved(GAME_MANIFESTS).map((s) => ({ title: SHELF_LABEL[s.shelf], parts: s.games.map((g) => ({ id: g.id, name: gameName(g.id) })) })),
  Picture: GameThumb,
  Extra: QuestionReports,
};

const firstGame: FirstStep = { id: 'games.first', order: 20, icon: 'gamepad', title: () => translate('home.firstSteps.game'), text: () => translate('home.firstSteps.gameText'), useDone: useHasPlayed, open: () => router.navigate(ROUTES.games) };

export const gamesModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'games.invite', order: 3, component: withSectionGate(manifest.id, InviteBanner) }, { id: 'games.popular', order: 9, component: PopularGamesSection }],
    profileLinks: [{ id: 'games.stats', order: 15, component: withSectionGate(manifest.id, StatsRow) }, { id: 'games.bag', order: 12, component: withSectionGate(manifest.id, BagRow) }],
  },
  // A game room shared in a chat is drawn by this module inside chat's message bubble (chat never imports games).
  extensions: { [FIRST_STEPS_EXTENSION]: [firstGame], [FEATURE_PARTS_EXTENSION]: [switches], [CHAT_MESSAGE_CARD_EXTENSION]: [inviteCard], [CHAT_PANEL_EXTENSION]: [chatPanel], [CHAT_ATTACHED_CARD_EXTENSION]: [chatGameCard], [CHAT_PERSON_EXTENSION]: [chatBond], [CHAT_SHARE_CARD_EXTENSION]: [sharedResult], [PUBLIC_PROFILE_EXTENSION]: [profileBond, profileStats] },
};

export const ChatGameScreen = withModuleGate(manifest.id, ChatGameScreenBase);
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
export const GameStatsScreen = withModuleGate(manifest.id, GameStatsScreenBase);
export const GameStatsOfScreen = withModuleGate(manifest.id, GameStatsOfScreenBase);
export const FittingRoomScreen = withModuleGate(manifest.id, withGameGate(FittingRoomScreenBase));
export const GameShopScreen = withModuleGate(manifest.id, withGameGate(GameShopScreenBase));
export const BagHubScreen = withModuleGate(manifest.id, BagHubScreenBase);
export const BagProfileScreen = withModuleGate(manifest.id, BagProfileScreenBase);
export const ShopHubScreen = withModuleGate(manifest.id, ShopHubScreenBase);
export const TogetherScreen = withModuleGate(manifest.id, TogetherScreenBase);
export const GameResultScreen = withModuleGate(manifest.id, GameResultScreenBase);
export const SubwayGameScreen = withModuleGate(manifest.id, withThisGame('subway', withPlayed(subwayClient.screens.play)));
export const SubwayLeaderboardScreen = withModuleGate(manifest.id, withThisGame('subway', subwayClient.screens.leaderboard));
export const RacingLeaderboardScreen = withModuleGate(manifest.id, withThisGame('racing', racingClient.screens.leaderboard));
export const RacingScreen = withModuleGate(manifest.id, withThisGame('racing', withPlayed(racingClient.screens.play)));
export { GameThumb } from './components/Covers';
export { useGameCatalog } from './hooks/gameQueries';
// The virtual venue (world module) shows a venue room's game tables with this panel.
export { VenueGameTables } from './components/VenueGameTables';
export type { CatalogEntry, GameCategory, GameManifest } from './engine/types';
/** The voice of my group over the whole app. */
export { CrewRuntime } from './crew/CrewRuntime';
