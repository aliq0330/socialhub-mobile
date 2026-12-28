import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { ROUTES } from '@/core/config';
import { afterGoodbye, useWorldContext, useWorldSessionStore } from '@/features/world';

/** Goes into a home: the server finds or opens its room, the world screen does the rest. */
export function useVisit() {
  const { services } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const visit = useCallback(
    async (ownerId: string) => {
      setBusy(ownerId);
      setProblem(null);
      await afterGoodbye();
      const r = await services.rooms.enterHome(ownerId);
      setBusy(null);
      if (!r.ok) return setProblem(r.message);
      setJoined(r.value);
      router.push(ROUTES.worldRoom(r.value.room.id));
    },
    [services, setJoined],
  );
  return { visit, busy, problem };
}
