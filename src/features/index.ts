import type { FeatureModule } from '@/core/modules';

import { accountModule } from './account';
import { avatarModule } from './avatar';
import { chatModule } from './chat';
import { communitiesModule } from './communities';
import { discoveryModule } from './discovery';
import { eventsModule } from './events';
import { friendsModule } from './friends';
import { gamesModule } from './games';
import { homesModule } from './homes';
import { placesModule } from './places';
import { mapModule } from './map';
import { moderationModule } from './moderation';
import { notificationsModule } from './notifications';
import { okeyModule } from './okey';
import { rewardsModule } from './rewards';
import { socialModule } from './social';
import { venuesModule } from './venues';
import { videoModule } from './video';
import { worldModule } from './world';
import { voiceModule } from './voice';

/**
 * Every feature module shipped in this build. This is the ONLY file that
 * lists features: adding a module means adding one import and one array entry.
 * Dependency order does not matter; the registry resolves it.
 */
export const featureModules: readonly FeatureModule[] = [
  accountModule,
  socialModule,
  friendsModule,
  chatModule,
  communitiesModule,
  eventsModule,
  gamesModule,
  okeyModule,
  voiceModule,
  videoModule,
  avatarModule,
  rewardsModule,
  notificationsModule,
  moderationModule,
  discoveryModule,
  venuesModule,
  worldModule,
  homesModule,
  placesModule,
  mapModule,
];

// Account / authentication. Route files import these, never deep paths.
export {
  AuthCallbackScreen,
  AuthErrorScreen,
  AuthLoadingScreen,
  EditProfileScreen,
  ForgotPasswordScreen,
  LoginScreen,
  PrivacySettingsScreen,
  PrivacyTextScreen,
  DeleteAccountScreen,
  PublicProfileScreen,
  ResetPasswordScreen,
  SignUpScreen,
  VerifyEmailScreen,
  WelcomeScreen,
  useAccountRuntime,
  useAuthState,
} from './account';

// Avatar creator screen and friends/social screens.
export {
  AvatarCreatorScreen,
  AvatarHomeRedirect,
  useAvatarOnboardingRedirect,
} from './avatar';
export { FindFriendsScreen, FriendsScreen, usePresenceHeartbeat } from './friends';

// Trust & safety (Phase 9): the person's own tools and the staff panel.
export {
  AccountStatusScreen,
  AdminAppealsScreen,
  AdminAuditScreen,
  AdminCommunitiesScreen,
  AdminCommunityScreen,
  AdminDemoScreen,
  AdminEconomyScreen,
  AdminPerfScreen,
  AdminHomeScreen,
  AdminReportScreen,
  AdminReportsScreen,
  AdminRoomScreen,
  AdminRoomsScreen,
  AdminSecurityScreen,
  AdminStaffScreen,
  AdminUserScreen,
  AdminUsersScreen,
  MutedPeopleScreen,
  SafetyScreen,
  MyReportsScreen,
} from './moderation';

// Screens that route files re-export. Routes import from here, never from deep paths.
export { ChannelScreen, CommunitiesScreen, CommunityCreateScreen, CommunityManageScreen, CommunityMembersScreen, CommunityScreen, JoinCommunityScreen } from './communities';
export { ExploreScreen, SearchScreen } from './discovery';
export { EventDetailScreen, EventFormScreen, EventPeopleScreen, EventsScreen } from './events';

// Realtime virtual world (Phase 4).
export {
  WorldCodeJoinScreen,
  WorldCreateRoomScreen,
  WorldDiscoverScreen,
  WorldJoinRoomScreen,
  WorldRoomsScreen,
  WorldScreen,
  WorldVenueScreen,
} from './world';
// Rewards, progression and the game economy (Phase 8).
export { GameCareerScreen, GameItemsScreen, GiftsScreen, RewardsCenterScreen, RewardsLeaderboardScreen, ShowcaseScreen, WalletScreen } from './rewards';
export { CreateGameRoomScreen, FittingRoomScreen, GameDetailScreen, GameHistoryScreen, GameLeaderboardScreen, GameResultScreen, GameRoomScreen, GameShopScreen, GamesScreen, NightfallScreen, EnkazScreen, PracticeScreen, QuickMatchScreen, RacingLeaderboardScreen, RacingScreen, ShopHubScreen, SoloGamesScreen, SubwayGameScreen, SubwayLeaderboardScreen, TogetherScreen } from './games';
export { InboxRuntime, useInboxCounts, ChatInfoScreen, ChatNotificationsScreen, ChatFileScreen, ChatScreen, ChatSearchScreen, JoinGroupScreen, MessagesScreen, NewChatScreen, NewGroupScreen } from './chat';
export { CommunityPostsScreen, ComposePostScreen, CreateScreen, PostDetailScreen, PostMediaScreen, TagScreen } from './social';
export { VenueDetailScreen, VenueRoomScreen, VirtualPlacesScreen } from './venues';
export { RoomDetailsScreen, VoiceRoomsScreen } from './voice';

// The world map (the Dünya tab).
export { WorldTabScreen } from './map';

// Homes: the 3D home builder.
export { HomeEditorScreen, MyHomeScreen } from './homes';
export { WeddingScreen } from './places';
