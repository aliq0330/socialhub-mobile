import { useQuery } from '@tanstack/react-query';

import { voiceRoomsService } from '../services/voiceRoomsService';

export const voiceKeys = {
  all: ['voice'] as const,
  rooms: () => [...voiceKeys.all, 'rooms'] as const,
  room: (id: string) => [...voiceKeys.all, 'room', id] as const,
};

export function useActiveRooms() {
  return useQuery({ queryKey: voiceKeys.rooms(), queryFn: () => voiceRoomsService.listActive() });
}

export function useVoiceRoom(id: string) {
  return useQuery({ queryKey: voiceKeys.room(id), queryFn: () => voiceRoomsService.getById(id), enabled: !!id });
}
