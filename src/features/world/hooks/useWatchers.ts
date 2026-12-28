import { useEffect, useRef, useState } from 'react';

import type { SeatPerson } from '../engine/seats';

import { useWorldContext } from './useWorldContext';

const LEAST_MS = 3000;

/**
 * Who watches. Asked only when it is needed: the list is open, or somebody unknown wrote or sent an emote (`strangers`). A name that was heard once is
 * kept for as long as one is in the room.
 */
export function useWatchers(roomId: string | null, count: number, open: boolean, strangers: string) {
  const { services } = useWorldContext();
  const [now, setNow] = useState<readonly SeatPerson[]>([]);
  const [known, setKnown] = useState<ReadonlyMap<string, SeatPerson>>(new Map());
  const asked = useRef({ at: 0, strangers: '' });
  useEffect(() => {
    if (!roomId || !services.seats || (!open && (strangers === '' || asked.current.strangers === strangers))) return undefined;
    let gone = false;
    const id = setTimeout(() => {
      asked.current = { at: Date.now(), strangers };
      void services.seats!.watchers(roomId).then((r) => {
        if (gone || !r.ok) return;
        setNow(r.value);
        setKnown((k) => new Map([...k, ...r.value.map((p) => [p.id, p] as const)]));
      });
    }, Math.max(0, LEAST_MS - (Date.now() - asked.current.at)));
    return () => {
      gone = true;
      clearTimeout(id);
    };
  }, [roomId, services, count, open, strangers]);
  return { watchers: now, known };
}
