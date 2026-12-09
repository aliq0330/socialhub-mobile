import { useQuery } from '@tanstack/react-query';

import { avatarService } from '../services/avatarService';

export const avatarKeys = {
  all: ['avatar'] as const,
  loadout: () => [...avatarKeys.all, 'loadout'] as const,
};

export function useAvatarLoadout() {
  return useQuery({ queryKey: avatarKeys.loadout(), queryFn: () => avatarService.getLoadout() });
}
