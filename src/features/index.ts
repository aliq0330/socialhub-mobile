import type { FeatureModule } from '@/core/modules';

import { avatarModule } from './avatar';
import { chatModule } from './chat';
import { communitiesModule } from './communities';
import { discoveryModule } from './discovery';
import { eventsModule } from './events';
import { friendsModule } from './friends';
import { gamesModule } from './games';
import { moderationModule } from './moderation';
import { notificationsModule } from './notifications';
import { rewardsModule } from './rewards';
import { socialModule } from './social';
import { venuesModule } from './venues';
import { videoModule } from './video';
import { voiceModule } from './voice';

/**
 * Every feature module shipped in this build. This is the ONLY file that
 * lists features: adding a module means adding one import and one array entry.
 * Dependency order does not matter; the registry resolves it.
 */
export const featureModules: readonly FeatureModule[] = [
  socialModule,
  friendsModule,
  chatModule,
  communitiesModule,
  eventsModule,
  gamesModule,
  voiceModule,
  videoModule,
  avatarModule,
  rewardsModule,
  notificationsModule,
  moderationModule,
  discoveryModule,
  venuesModule,
];

// Screens that route files re-export. Routes import from here, never from deep paths.
export { CommunitiesScreen } from './communities';
export { ExploreScreen } from './discovery';
export { EventsScreen } from './events';
export { GamesScreen } from './games';
export { MessagesScreen } from './chat';
export { CreateScreen } from './social';
export { VenueDetailScreen, VenueRoomScreen, VirtualPlacesScreen } from './venues';
export { RoomDetailsScreen, VoiceRoomsScreen } from './voice';
