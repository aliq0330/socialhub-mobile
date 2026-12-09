/**
 * Single source of truth for app paths. Features link through these constants
 * instead of hard-coding strings, so route files can move without breaking them.
 */
export const ROUTES = {
  home: '/',
  explore: '/explore',
  create: '/create',
  messages: '/messages',
  profile: '/profile',
  events: '/events',
  games: '/games',
  communities: '/communities',
  voiceRooms: '/voice-rooms',
  settings: '/settings',
  venues: '/venues',
  venue: (venueTypeId: string) => `/venue/${encodeURIComponent(venueTypeId)}`,
  venueRoom: (roomId: string) => `/venue-room/${encodeURIComponent(roomId)}`,
  room: (id: string) => `/room/${encodeURIComponent(id)}`,
} as const;
