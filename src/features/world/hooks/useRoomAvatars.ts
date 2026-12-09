import { useEffect, useMemo, useRef, useState } from 'react';

import { useMyAvatar } from '@/features/avatar';

import type { AvatarConfig } from '../../avatar/domain/types';
import type { UserId } from '../engine/types';
import { demoAvatarFor } from '../services/mock/demoAvatars';

import { useWorldContext } from './useWorldContext';

const REFRESH_MIN_MS = 4000;

/**
 * Avatars for everyone in the room, by user id. Mine comes from my stored avatar; other real players' come from the
 * backend (`list_room_avatars`, which only answers for members of the same live room) and are cached, so a known
 * player is never fetched again until their avatar changes. Demo bots get generated looks. Anyone without an avatar
 * is simply missing from the map and drawn as the generated stand-in.
 */
export function useRoomAvatars(roomId: string | null, otherIds: readonly UserId[]): ReadonlyMap<UserId, AvatarConfig> {
  const { services, me, live } = useWorldContext();
  const mine = useMyAvatar().data?.config ?? null;
  const [version, setVersion] = useState(0);
  const lastRefresh = useRef(0);
  const known = useRef(new Set<string>());

  useEffect(() => {
    known.current = new Set();
    lastRefresh.current = 0;
    services.avatars?.clear();
  }, [roomId, services]);

  const idsKey = otherIds.join(',');
  useEffect(() => {
    if (!live || !roomId || !services.avatars) return undefined;
    const fresh = otherIds.filter((id) => !known.current.has(id));
    if (fresh.length === 0) return undefined;
    const wait = Math.max(0, REFRESH_MIN_MS - (Date.now() - lastRefresh.current));
    const timer = setTimeout(() => {
      lastRefresh.current = Date.now();
      for (const id of fresh) known.current.add(id);
      void services.avatars?.refresh(roomId).then((r) => {
        if (r.ok && r.value.length > 0) setVersion((v) => v + 1);
      });
    }, wait);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, roomId, idsKey]);

  return useMemo(() => {
    const out = new Map<UserId, AvatarConfig>();
    if (mine) out.set(me.userId, mine);
    for (const id of otherIds) {
      if (!live) out.set(id, demoAvatarFor(id));
      else {
        const a = services.avatars?.get(id);
        if (a) out.set(id, a.config);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, me.userId, live, idsKey, version]);
}
