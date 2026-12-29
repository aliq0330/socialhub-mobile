import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { refreshAppGate } from '@/core/appGate';

import type { FeatureSwitches, GameSwitchState } from '../types';
import { moderationKeys, need, unwrap, useModerationUser } from './useModeration';

const useKey = () => {
  const { user, live } = useModerationUser();
  return { key: [...moderationKeys.admin(user), 'switches'] as const, live };
};

/** What is open and what is closed, as the server has it (moderators and admins). */
export function useSwitches() {
  const { key, live } = useKey();
  return useQuery({ queryKey: key, queryFn: () => need().switches(), enabled: live, staleTime: 15_000 });
}

function useSwitching<V>(fn: (v: V) => Promise<FeatureSwitches>) {
  const { key } = useKey();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (now) => {
      qc.setQueryData(key, now);
      // this phone follows at once; the others when they come to the front
      void refreshAppGate();
    },
    onError: () => void qc.invalidateQueries({ queryKey: key }),
  });
}

export const useSetFeature = () => useSwitching((v: { id: string; on: boolean; note: string }) => unwrap(need().setFeature(v.id, v.on, v.note)));
export const useSetGame = () => useSwitching((v: { id: string; state: GameSwitchState; note: string }) => unwrap(need().setGame(v.id, v.state, v.note)));
