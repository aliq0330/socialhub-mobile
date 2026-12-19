import { ROUTES } from '@/core/config';
import type { ExploreCategory } from '../types';
import { translate } from '../../../core/i18n/translate.ts';

/**
 * Static catalogue of places Explore can send people to. It only references
 * module ids and route paths, never feature code.
 */
export const EXPLORE_CATEGORIES: readonly ExploreCategory[] = [
  { id: 'venues', get title() { return translate('common.shared.virtualPlaces'); }, get description() { return translate('explore.discoveryService.weddingHallCourtroomConcertCinema'); }, icon: 'business', accent: 4, moduleId: 'venues', href: ROUTES.venues },
  { id: 'voice', get title() { return translate('common.shared.voiceRooms'); }, get description() { return translate('explore.discoveryService.dropIntoLiveConversations'); }, icon: 'mic', accent: 0, moduleId: 'voice', href: ROUTES.voiceRooms },
  { id: 'events', get title() { return translate('common.shared.events'); }, get description() { return translate('explore.discoveryService.gameNightsMeetupsTournaments'); }, icon: 'calendar', accent: 3, moduleId: 'events', href: ROUTES.events },
  { id: 'games', get title() { return translate('common.shared.games'); }, get description() { return translate('explore.discoveryService.playFriendsOnline'); }, icon: 'game-controller', accent: 2, moduleId: 'games', href: ROUTES.games },
  { id: 'communities', get title() { return translate('common.shared.communities'); }, get description() { return translate('explore.discoveryService.findPeople'); }, icon: 'people-circle', accent: 1, moduleId: 'communities', href: ROUTES.communities },
];
