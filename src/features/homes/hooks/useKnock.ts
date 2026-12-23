import { useIsFocused } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useWorldContext } from '@/features/world';

import { homeServiceFor, type DoorState, type Knock } from '../services';

function useHomeService() {
  const { live, me } = useWorldContext();
  return { live, me, service: homeServiceFor(live, { id: me.userId, name: me.displayName }) };
}
const HOUR = 3_600_000;

/** The door of somebody whose home is not open to me: knock, then wait for the answer. */
export function useDoor(ownerId: string | null) {
  const { live, me, service } = useHomeService();
  const qc = useQueryClient();
  const key = ['homes', 'door', me.userId, ownerId];
  const door = useQuery<DoorState>({
    queryKey: key,
    enabled: live && !!ownerId,
    staleTime: 0,
    refetchInterval: (q) => (q.state.data === 'waiting' ? 4000 : false),
    queryFn: async () => {
      const r = await service.door(ownerId!);
      if (r.ok) return r.value;
      if (r.code === 'missing') return 'none';
      throw new Error(r.message);
    },
  });
  const knock = useMutation({
    mutationFn: async () => {
      const r = await service.knock(ownerId!);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    onSuccess: (state) => qc.setQueryData(key, state),
  });
  return { state: door.data ?? 'none', knock: () => knock.mutate(), busy: knock.isPending, problem: knock.error?.message ?? null };
}

/** Who stands at my door, while the screen that asks is in view. */
export function useKnocks() {
  const { live, me, service } = useHomeService();
  const focused = useIsFocused();
  const qc = useQueryClient();
  const key = ['homes', 'knocks', me.userId];
  const waiting = useQuery<Knock[]>({
    queryKey: key,
    enabled: live && focused,
    // asked at every return to the screen; a server without knocking is not asked again and again
    staleTime: 10_000,
    refetchInterval: (q) => (focused && !q.state.error ? 12_000 : false),
    retry: false,
    gcTime: HOUR,
    queryFn: async () => {
      const r = await service.knocks();
      if (r.ok) return r.value;
      throw new Error(r.message);
    },
  });
  const answer = useMutation({
    mutationFn: async (a: { guest: string; letIn: boolean }) => {
      const r = await service.answer(a.guest, a.letIn);
      // answered elsewhere, or the guest has gone: nothing is left to say
      if (!r.ok && r.code !== 'not_found') throw new Error(r.message);
      return a.guest;
    },
    onSuccess: (guest) => qc.setQueryData<Knock[]>(key, (old) => old?.filter((k) => k.id !== guest)),
  });
  return { waiting: waiting.data ?? [], answer: (guest: string, letIn: boolean) => answer.mutate({ guest, letIn }), busy: answer.isPending ? answer.variables.guest : null, problem: answer.error?.message ?? null };
}
