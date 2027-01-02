import { useCallback, useEffect, useRef, useState } from 'react';

import { useT } from '@/core/i18n';

import type { RoomNote } from '../components/RoomChat';
import type { Participant } from '../engine/types';
import { personName } from '../labels';

const KEEP = 12;

/** Who came and who went while I am here, as quiet lines in the chat of the waiting room. Nothing is sent or kept; times are the server's, so they stand in their order. */
export function useRoomNotes(players: readonly Participant[], me: string | null, offset: number): [readonly RoomNote[], (text: string) => void] {
  const t = useT();
  const [notes, setNotes] = useState<readonly RoomNote[]>([]);
  const known = useRef<Map<string, string> | null>(null);
  const count = useRef(0);
  const skew = useRef(offset);
  skew.current = offset;
  const add = useCallback((text: string) => { count.current += 1; const n = { id: `n${count.current}`, at: Date.now() - skew.current, text }; setNotes((l) => [...l, n].slice(-KEEP)); }, []);
  const stamp = players.map((p) => p.userId).sort().join();
  useEffect(() => {
    const now = new Map(players.map((p) => [p.userId, personName(p.user)]));
    const before = known.current;
    known.current = now;
    if (!before) return;
    for (const [id, name] of now) if (!before.has(id) && id !== me) add(t('games.room.came', { name }));
    for (const [id, name] of before) if (!now.has(id) && id !== me) add(t('games.room.left', { name }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, me, add]);
  return [notes, add];
}
