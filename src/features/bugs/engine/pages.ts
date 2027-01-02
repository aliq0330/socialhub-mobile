/** What a page is called, by its route pattern: the staff reads the name in their own language. A page that is not here shows its pattern. Pure. */
import type { TKey } from '../../../core/i18n/resources.ts';

const PAGES: Readonly<Record<string, TKey>> = {
  '/': 'navigation.tabs.home', '/world': 'navigation.tabs.world', '/games': 'common.shared.games', '/messages': 'common.shared.messages', '/profile': 'common.shared.profile',
  '/settings': 'navigation.rootStack.settings', '/features': 'settings.settingsScreen.features', '/edit-profile': 'common.shared.editProfile', '/privacy': 'common.shared.privacy',
  '/friends': 'common.shared.friends', '/find-friends': 'friends.findFriendsScreen.title', '/search': 'explore.search.title', '/user/[username]': 'common.shared.profile',
  '/post/[id]': 'posts.detail.title', '/compose': 'posts.compose.title', '/tag/[tag]': 'posts.tag.title', '/community/[id]/posts': 'posts.community.title',
  '/events': 'common.shared.events', '/events/new': 'events.form.newTitle', '/events/[id]/edit': 'events.form.editTitle', '/events/[id]/people': 'events.people.title', '/events/[id]': 'common.shared.events',
  '/rewards': 'rewards.center.title', '/rewards/items/[scope]': 'rewards.center.store', '/rewards/leaderboard': 'rewards.leaderboard.title', '/rewards/wallet': 'rewards.wallet.title',
  '/rewards/gifts': 'rewards.gifts.title', '/rewards/showcase': 'rewards.showcase.title', '/rewards/game/[gameId]': 'rewards.career.screenTitle',
  '/safety': 'moderation.settings.title', '/safety/reports': 'moderation.titles.myReports', '/safety/muted': 'moderation.titles.muted', '/safety/status': 'moderation.titles.accountStatus',
  '/admin': 'moderation.titles.admin', '/admin/bugs': 'bugs.staff.title', '/admin/bug/[id]': 'bugs.staff.one', '/admin/users': 'moderation.titles.adminUsers', '/admin/reports': 'moderation.titles.adminReports', '/admin/features': 'moderation.titles.adminFeatures', '/admin/engines': 'moderation.titles.adminEngines', '/admin/engine/[way]': 'moderation.titles.adminEngines',
  '/games/[gameId]': 'bugs.pages.gamePage', '/games/[gameId]/new': 'games.create.title', '/games/[gameId]/match': 'games.match.title', '/games/room/[roomId]': 'bugs.pages.gameRoom', '/games/chat/[messageId]': 'bugs.pages.chatGame',
  '/games/solo/[gameId]': 'bugs.pages.solo', '/games/solo/racing': 'bugs.pages.solo', '/games/solo/subway': 'bugs.pages.solo', '/games/solo': 'games.local.title',
  '/games/shop': 'gameShop.hubTitle', '/games/bag': 'gameShop.bag.title', '/games/bag/profile': 'gameShop.bag.profile', '/games/shop/[gameId]': 'gameShop.title', '/games/shop/[gameId]/try': 'gameShop.title', '/games/leaderboard': 'games.leaderboard.title', '/games/history': 'games.history.title',
  '/games/result/[sessionId]': 'games.results.screenTitle', '/games/together/[userId]': 'games.together.title', '/games/group': 'games.group.title', '/games/stats': 'games.stats.title', '/games/stats/[gameId]': 'games.stats.title',
  '/chat/[id]': 'messages.room.title', '/chat/search/[id]': 'messages.room.searchInChat', '/chat/new': 'messages.newChat.title', '/chat/new-group': 'messages.group.newTitle', '/chat/info/[id]': 'messages.group.infoTitle',
  '/chat/notifications': 'messages.notifications.heading', '/chat/join/[token]': 'messages.group.joinTitle',
  '/community/new': 'communities.create.title', '/community/[id]/members': 'communities.members.title', '/community/[id]/manage': 'communities.manage.title', '/community/[id]/channel/[channelId]': 'communities.detail.channels',
  '/world/room/[roomId]': 'bugs.pages.venueRoom', '/world/venue/[id]': 'bugs.pages.venuePage', '/homes': 'bugs.pages.home', '/homes/edit': 'bugs.pages.homeEditor', '/avatar/creator': 'bugs.pages.avatar', '/explore': 'common.shared.explore',
  '/communities': 'common.shared.communities',
};
export const pageKey = (route: string): TKey | null => PAGES[route] ?? null;
export const knownPages = (): string[] => Object.keys(PAGES);
