import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '@/core/i18n';
import { Sheet } from '@/shared/components';

import { RoomChat } from '../../components/RoomChat';
import { useRoomChat } from '../../hooks/gameQueries';
import { TurnHint } from '../../kit/TurnHint';
import { useTurned } from '../../kit/orientation';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import type { TableHand, TableState } from './client/table.ts';
import { useRack } from './client/useRack.ts';
import { OkeyTable } from './components/OkeyTable';
import { isCpu, type View as Match } from './engine/engine';
import type { OkeyAction } from './rules.ts';
import { sentence, tableSeats } from './seats';

/** Okey and 101 in a room like every other game: this file puts what the referee says onto the table, and its moves back. */
export function OkeyView({ snapshot, session, me, playing, offset, act, onLeave, connection, fitting }: GameViewProps) {
  const t = useT();
  const settled = useTurned(!fitting);
  const v = session.view as unknown as Match;
  const watching = v.seat === null || !playing;
  // a practice match has no code, no chat and nobody to report
  const online = snapshot.room.code !== '';
  const [chatting, setChatting] = useState(false);
  const chat = useRoomChat(snapshot.room.id, online, false);
  const { rack, setRack, assist, result } = useRack(session.id, v.table);
  const [refused, setRefused] = useState<{ code: string; seq: number } | null>(null);

  // One tap can be several moves (adding every tile that fits): they go one after another, and what is left is dropped with the first refusal.
  const queue = useRef<OkeyAction[]>([]);
  const busy = useRef(false);
  const tell = useCallback((code: string | null) => { if (code) setRefused((x) => ({ code, seq: (x?.seq ?? 0) + 1 })); }, []);
  const latest = useRef(act);
  latest.current = act;
  const move = useCallback((action: OkeyAction) => {
    queue.current.push(action);
    if (busy.current) return;
    busy.current = true;
    void (async () => {
      for (let a = queue.current.shift(); a; a = queue.current.shift()) {
        const code = await latest.current({ type: 'move', move: a });
        if (code) { queue.current = []; tell(code); }
      }
      busy.current = false;
    })();
  }, [tell]);
  const send = useCallback((type: 'next' | 'back') => { void latest.current({ type }).then(tell); }, [tell]);
  const hand = useMemo<TableHand>(() => ({ move, setRack, assist }), [move, setRack, assist]);

  const seats = useMemo(() => tableSeats(v, session.cpu ?? [], (id) => {
    if (isCpu(id)) return { name: t('arcade.kit.computer', { n: Number(id.slice(4)) }), avatar: null };
    const p = session.players.find((x) => x.id === id);
    return { name: id === me ? t('games.results.you') : personName(p), avatar: p?.avatarUrl ?? null };
  }), [v, session.cpu, session.players, me, t]);

  // Penalties and tiles put back: everything after what this phone has already told. Whoever opens the table late is not told old news.
  const [told, setTold] = useState(() => v.log.at(-1)?.seq ?? 0);
  const events = useMemo(() => v.log.filter((x) => x.seq > told).map((x) => x.e), [v.log, told]);
  const last = v.log.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (last === told) return;
    const id = setTimeout(() => setTold(last), 400);
    return () => clearTimeout(id);
  }, [last, told]);

  const said = useMemo(() => (chat.data ?? []).slice(-12).flatMap((m) => {
    const seat = v.seats.indexOf(m.userId);
    return seat < 0 ? [] : [{ seat: seat as 0 | 1 | 2 | 3, text: m.body, at: Date.parse(m.createdAt) + offset }];
  }), [chat.data, v.seats, offset]);

  const state: TableState = {
    view: v.table, watching, seats, code: online ? snapshot.room.code : null, rack,
    turnEndsAt: session.deadline !== null && v.turnEndsAt !== null ? v.turnEndsAt + offset : 0,
    events, eventSeq: last, connected: connection !== 'reconnecting' && connection !== 'closed', said, assist: result,
  };
  const there = v.seats.filter((id) => !isCpu(id) && !v.gone.includes(id) && !v.asleep.includes(id));
  return (
    <>
      <OkeyTable
        state={state} hand={hand} settled={settled} refused={refused}
        pause={v.phase === 'break' ? { ready: me !== null && v.ready.includes(me), waiting: there.filter((id) => !v.ready.includes(id)).length, endsAt: session.deadline === null ? null : Date.parse(session.deadline) + offset } : null}
        onNext={() => send('next')} onBack={me !== null && v.asleep.includes(me) ? () => send('back') : null}
        onLeave={() => onLeave?.()} onChat={() => setChatting(true)}
      />
      {fitting ? null : <TurnHint />}
      {online ? (
        <Sheet visible={chatting} title={t('okey.chat.title')} onClose={() => setChatting(false)} dim={false}>
          <RoomChat roomId={snapshot.room.id} quick={sentence(t)} />
        </Sheet>
      ) : null}
    </>
  );
}
