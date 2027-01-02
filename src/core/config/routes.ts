/**
 * Single source of truth for app paths. Features link through these constants
 * instead of hard-coding strings, so route files can move without breaking them.
 */
export const ROUTES = {
  home: '/',
  explore: '/explore',
  create: '/create',
  messages: '/messages',
  chat: (conversationId: string) => `/chat/${encodeURIComponent(conversationId)}`,
  chatInfo: (conversationId: string) => `/chat/info/${encodeURIComponent(conversationId)}`,
  chatSearch: (conversationId: string) => `/chat/search/${encodeURIComponent(conversationId)}`,
  /** A photo of a chat, full screen. */
  /** The file of one message over the whole screen. `shared`: opened from the list of what was shared; `closed`: nobody writes or reacts there any more. */
  chatFile: (conversationId: string, seq: number, options?: { shared?: boolean; closed?: boolean }) =>
    `/chat/file?chat=${encodeURIComponent(conversationId)}&seq=${seq}${options?.shared ? '&from=shared' : ''}${options?.closed ? '&closed=1' : ''}`,
  chatNew: '/chat/new',
  chatNewGroup: '/chat/new-group',
  chatNotifications: '/chat/notifications',
  chatJoin: (token: string) => `/chat/join/${encodeURIComponent(token)}`,
  profile: '/profile',
  events: '/events',
  eventNew: '/events/new',
  event: (eventId: string) => `/events/${encodeURIComponent(eventId)}`,
  eventEdit: (eventId: string) => `/events/${encodeURIComponent(eventId)}/edit`,
  eventPeople: (eventId: string) => `/events/${encodeURIComponent(eventId)}/people`,
  games: '/games',
  gameDetail: (gameId: string) => `/games/${encodeURIComponent(gameId)}`,
  /** `stake`: the chip table, `choice`: the kind of game (`quickBy`, Okey: classic or 101) chosen on the game's page. */
  gameNew: (gameId: string, visibility?: 'private' | 'friends', stake?: number, choice?: string) => {
    const q = [visibility ? `visibility=${visibility}` : '', stake ? `stake=${stake}` : '', choice ? `as=${encodeURIComponent(choice)}` : ''].filter(Boolean).join('&');
    return `/games/${encodeURIComponent(gameId)}/new${q ? `?${q}` : ''}`;
  },
  /** New game table inside the virtual venue room the user is in (the server checks that they are in it). */
  gameNewAtVenue: (gameId: string, venueRoomId: string) => `/games/${encodeURIComponent(gameId)}/new?venue=${encodeURIComponent(venueRoomId)}`,
  gameMatch: (gameId: string, stake?: number, choice?: string) => {
    const q = [stake ? `stake=${stake}` : '', choice ? `as=${encodeURIComponent(choice)}` : ''].filter(Boolean).join('&');
    return `/games/${encodeURIComponent(gameId)}/match${q ? `?${q}` : ''}`;
  },
  /** A game played in a chat, over that chat; `watch`: the finished round of this person (docs/CHAT-GAMES.md). */
  chatGame: (messageId: string, watch?: string) => `/games/chat/${encodeURIComponent(messageId)}${watch ? `?watch=${encodeURIComponent(watch)}` : ''}`,
  gameRoom: (roomId: string) => `/games/room/${encodeURIComponent(roomId)}`,
  /** The "play on your phone" page: the games that run on the phone alone. */
  gamesSolo: '/games/solo',
  /** A solo game that runs on the phone alone (no room, no server), by its id. */
  /** The fighter's own pages: `loadout`, `settings`, `career`. */
  gameSolo: (soloId: string) => `/games/solo/${encodeURIComponent(soloId)}`,
  /** The stores of all games, and the store, missions and reward road of one. */
  gameShops: '/games/shop',
  gameShop: (gameId: string, tab?: 'bag' | 'missions' | 'road') => `/games/shop/${encodeURIComponent(gameId)}${tab ? `?tab=${tab}` : ''}`,
  /** A game's store with one of its goods opened. */
  gameShopItem: (gameId: string, itemId: string, tab?: 'bag') => `/games/shop/${encodeURIComponent(gameId)}?item=${encodeURIComponent(itemId)}${tab ? `&tab=${tab}` : ''}`,
  /** Everything I own in every game, and what of it is seen on my profile. */
  gameBag: '/games/bag',
  gameBagProfile: '/games/bag/profile',
  /** The fitting room of a store, with one item put on. */
  gameShopTry: (gameId: string, itemId?: string) => `/games/shop/${encodeURIComponent(gameId)}/try${itemId ? `?item=${encodeURIComponent(itemId)}` : ''}`,
  gameLeaderboard: '/games/leaderboard',
  /** The leaderboard opened on one game. */
  gameLeaderboardFor: (gameId: string) => `/games/leaderboard?game=${encodeURIComponent(gameId)}`,
  /** One finished game from my history. */
  gameResult: (sessionId: string) => `/games/result/${encodeURIComponent(sessionId)}`,
  subwayLeaderboard: (mode?: 'solo' | 'race') => `/games/solo/subway-leaderboard${mode ? `?mode=${mode}` : ''}`,
  racingLeaderboard: (key?: { track: string; laps: number; mode: string }, tab?: 'history') =>
    `/games/solo/racing-leaderboard${key ? `?track=${key.track}&laps=${key.laps}&mode=${key.mode}` : tab ? `?tab=${tab}` : ''}`,
  /** My group before a game: gather, choose, look for a rival (docs/GAME-GROUPS.md). */
  gameGroup: () => '/games/group',
  gameHistory: '/games/history',
  /** Game statistics: mine, or somebody else's as far as they show them; and one game of them. */
  gameStats: (userId?: string) => `/games/stats${userId ? `?user=${encodeURIComponent(userId)}` : ''}`,
  gameStatsOf: (gameId: string, userId?: string) => `/games/stats/${encodeURIComponent(gameId)}${userId ? `?user=${encodeURIComponent(userId)}` : ''}`,
  /** What I and one other person played together, and our bond. */
  gamesTogether: (userId: string) => `/games/together/${encodeURIComponent(userId)}`,
  // Rewards, progression and the game economy (Phase 8)
  rewards: '/rewards',
  rewardsGame: (gameId: string) => `/rewards/game/${encodeURIComponent(gameId)}`,
  rewardsItems: (scope: string) => `/rewards/items/${encodeURIComponent(scope)}`,
  rewardsLeaderboard: (scope?: string) => `/rewards/leaderboard${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`,
  rewardsWallet: '/rewards/wallet',
  rewardsGifts: '/rewards/gifts',
  rewardsShowcase: '/rewards/showcase',
  /** One post with its comments (also the target of the share link). */
  post: (postId: string) => `/post/${encodeURIComponent(postId)}`,
  /** New post. `community` preselects a community; `pick` opens the photo or video picker at once. */
  compose: (options?: { community?: string; pick?: 'photo' | 'video' }) => {
    const query = [options?.community ? `community=${encodeURIComponent(options.community)}` : '', options?.pick ? `pick=${options.pick}` : ''].filter(Boolean).join('&');
    return `/compose${query ? `?${query}` : ''}`;
  },
  /** Full-screen viewer of a post's photos, opened on photo number `index` (0-based). */
  postMedia: (id: string, index = 0) => `/post/${encodeURIComponent(id)}/media?index=${index}`,
  tag: (tag: string) => `/tag/${encodeURIComponent(tag)}`,
  communities: '/communities',
  community: (id: string) => `/community/${encodeURIComponent(id)}`,
  communityNew: '/community/new',
  communityPosts: (id: string) => `/community/${encodeURIComponent(id)}/posts`,
  communityMembers: (id: string) => `/community/${encodeURIComponent(id)}/members`,
  communityManage: (id: string) => `/community/${encodeURIComponent(id)}/manage`,
  communityChannel: (id: string, channelId: string) => `/community/${encodeURIComponent(id)}/channel/${encodeURIComponent(channelId)}`,
  communityJoin: (token: string) => `/community/join/${encodeURIComponent(token)}`,
  search: '/search',
  settings: '/settings',
  editProfile: '/edit-profile',
  privacy: '/privacy',
  /** Both texts open for everybody, signed in or not (sign-up links to them, and the stores ask for the address). */
  terms: '/terms',
  privacyText: '/privacy-text',
  features: '/features',
  deleteAccount: '/delete-account',
  friends: '/friends',
  /** The friends screen opened on its "blocked" tab. */
  friendsBlocked: '/friends?tab=blocked',
  findFriends: '/find-friends',
  avatar: '/avatar',
  avatarCreator: '/avatar/creator',
  /** The wardrobe, open at what one is married in. */
  weddingClothes: '/avatar/creator?part=wedding',
  welcome: '/welcome',
  login: '/login',
  signUp: '/sign-up',
  user: (username: string) => `/user/${encodeURIComponent(username)}`,
  // Trust & safety (Phase 9): the person's own tools
  safety: '/safety',
  safetyReports: '/safety/reports',
  safetyMuted: '/safety/muted',
  safetyStatus: '/safety/status',
  // Staff panel (Phase 9). The server checks the role on every call; these routes only hold screens.
  admin: '/admin',
  adminUsers: '/admin/users',
  adminUser: (userId: string) => `/admin/user/${encodeURIComponent(userId)}`,
  adminReports: '/admin/reports',
  adminReport: (reportId: string) => `/admin/report/${encodeURIComponent(reportId)}`,
  adminAppeals: '/admin/appeals',
  adminSecurity: '/admin/security',
  adminAudit: '/admin/audit',
  adminRooms: '/admin/rooms',
  adminRoom: (roomId: string) => `/admin/room/${encodeURIComponent(roomId)}`,
  adminCommunities: '/admin/communities',
  adminCommunity: (communityId: string) => `/admin/community/${encodeURIComponent(communityId)}`,
  adminEconomy: '/admin/economy',
  adminStaff: '/admin/staff',
  adminPerf: '/admin/performance',
  adminEngines: '/admin/engines',
  adminEngine: (way: string) => `/admin/engine/${way}` as const,
  adminUsage: '/admin/usage',
  adminMatch: '/admin/match',
  adminFeatures: '/admin/features',
  adminGames: '/admin/games',
  adminBugs: '/admin/bugs',
  adminBug: (bugId: string) => `/admin/bug/${encodeURIComponent(bugId)}`,
  adminDemo: '/admin/demo',
  // Realtime virtual world (Phase 4)
  world: '/world',
  /** The map, and from there into this person's home. */
  worldHome: (userId: string) => `/world?home=${encodeURIComponent(userId)}`,
  /** The map at an apartment building. */
  worldBuilding: (buildingId: string) => `/world?building=${encodeURIComponent(buildingId)}`,
  worldCredits: '/world/credits',
  worldVenue: (venueId: string) => `/world/venue/${encodeURIComponent(venueId)}`,
  worldRooms: (venueId: string) => `/world/rooms/${encodeURIComponent(venueId)}`,
  worldCreate: (venueId: string) => `/world/create/${encodeURIComponent(venueId)}`,
  worldJoin: (roomId: string) => `/world/join/${encodeURIComponent(roomId)}`,
  worldCode: '/world/code',
  /** Proposals, the wedding, invitations (the wedding hall's page). */
  wedding: '/wedding',
  // Homes people build themselves
  homes: '/homes',
  homeEditor: '/homes/edit',
  worldRoom: (roomId: string) => `/world/room/${encodeURIComponent(roomId)}`,
} as const;
