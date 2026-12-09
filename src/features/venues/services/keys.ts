export const venueKeys = {
  all: ['venues'] as const,
  rooms: (venueTypeId?: string) => [...venueKeys.all, 'rooms', venueTypeId ?? 'all'] as const,
  room: (roomId: string) => [...venueKeys.all, 'room', roomId] as const,
  events: (roomId: string) => [...venueKeys.all, 'events', roomId] as const,
};
