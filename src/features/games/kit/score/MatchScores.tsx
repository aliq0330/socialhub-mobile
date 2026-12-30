import { useEffect, useRef, useState, type RefObject } from 'react';
import { useStore } from 'zustand';

import { useT } from '@/core/i18n';
import { useBackCloses } from '@/shared/venue/RoomHud';

import type { SessionSnapshot } from '../../engine/types';
import { personName } from '../../labels';
import type { Desk } from '../talk/desk';

import { ScoreSheet } from './ScoreSheet';
import type { ScoreSource, ScoreTable } from './types';

const REFRESH_MS = 400;
/** A view needs a moment to say that it now plays what has just arrived. */
const SETTLE_MS = 90;

/** The scoreboard of the running match, while it is open. Its numbers never run ahead of what the picture has shown (`useScoreHold`). */
export function MatchScores({ gameId, desk, source, session, me, holds, released }: {
  gameId: string; desk: Desk; source: ScoreSource; session: SessionSnapshot; me: string | null; holds: RefObject<Set<object>>; released: number;
}) {
  const t = useT();
  const open = useStore(desk.store, (s) => s.score);
  const close = () => desk.store.setState({ score: false });
  useBackCloses(open, close);
  const shown = useRef(session);
  const latest = useRef(session);
  latest.current = session;
  if (shown.current.id !== session.id) shown.current = session;
  useEffect(() => {
    const id = setTimeout(() => { if (holds.current.size === 0) shown.current = latest.current; }, SETTLE_MS);
    return () => clearTimeout(id);
  }, [session, released, holds]);

  const [table, setTable] = useState<ScoreTable | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    let last = '';
    const read = () => {
      const s = shown.current;
      const next = source({ session: s, live: desk.live.read?.() ?? null, me, t, name: (id) => (id === me ? t('games.results.you') : id.startsWith('cpu:') ? t('arcade.kit.computer', { n: id.slice(4) }) : personName(s.players.find((p) => p.id === id))) });
      const key = JSON.stringify(next);
      if (key !== last) { last = key; setTable(next); }
    };
    read();
    const id = setInterval(read, REFRESH_MS);
    return () => clearInterval(id);
  }, [open, source, desk, me, t]);
  if (!open) return null;
  const people = new Map(session.players.map((p) => [p.id, p]));
  return <ScoreSheet gameId={gameId} table={table} people={people} onClose={close} onPerson={desk.chat || desk.scores ? (id) => desk.person(people.get(id)) : undefined} />;
}
