import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '@/core/i18n';
import { ReportSheet } from '@/features/moderation';
import { useRoomChat } from '../../hooks/gameQueries';
import { TurnHint } from '../../kit/TurnHint';
import { useMatchKit } from '../../kit/useMatchKit';
import { useTicking } from '../../kit/useTicking';
import { useOpenPerson } from '../../kit/talk/desk';
import { useTurned } from '../../kit/orientation';
import { personName } from '../../labels';
import { gamesService, newActionId } from '../../services';
import type { GameViewProps } from '../types';

import { heardBetween } from './client/heard.ts';
import type { TableHand, TableState } from './client/table.ts';
import { useRack } from './client/useRack.ts';
import { OkeyTable } from './components/OkeyTable';
import { OkeySkinProvider } from './components/skin.ts';
import type { Talk, TalkLine } from './components/TalkPanel';
import { isCpu, type View as Match } from './engine/engine';
import { TURN_MS } from './engine/types.ts';
import { shownScores } from './engine/view.ts';
import { okeyKit } from './kit';
import type { OkeyAction } from './rules.ts';
import { sentence, tableSeats } from './seats';

/** Okey and 101 in a room like every other game: this file puts what the referee says onto the table, and its moves back. */
export function OkeyView({ snapshot, session, me, playing, offset, act, onLeave, connection, fitting }: GameViewProps) {
  const t = useT();
  const settled = useTurned(!fitting);
  const kit = useMatchKit(okeyKit, { inline: true });
  const { audio, feel } = kit;
  const v = session.view as unknown as Match;
  const watching = v.seat === null || !playing;
  // a practice match is played on this phone: nobody reads along and nobody can be reported
  const online = session.id !== 'local';
  const chat = useRoomChat(snapshot.room.id, online, false);
  const { rack, setRack, wish, assist, result } = useRack(session.id, v.table);
  const [refused, setRefused] = useState<{ code: string; seq: number } | null>(null);

  // One tap can be several moves (adding every tile that fits): they go one after another, and what is left is dropped with the first refusal.
  const queue = useRef<OkeyAction[]>([]);
  const busy = useRef(false);
  const tell = useCallback((code: string | null) => { if (code) setRefused((x) => ({ code, seq: (x?.seq ?? 0) + 1 })); }, []);
  const loud = useRef(audio);
  loud.current = audio;
  const latest = useRef(act);
  latest.current = act;
  const move = useCallback((action: OkeyAction) => {
    queue.current.push(action);
    if (busy.current) return;
    busy.current = true;
    void (async () => {
      for (let a = queue.current.shift(); a; a = queue.current.shift()) {
        const code = await latest.current({ type: 'move', move: a });
        if (code) { queue.current = []; tell(code); loud.current.play('bad'); }
      }
      busy.current = false;
    })();
  }, [tell]);
  const send = useCallback((type: 'next' | 'back') => { void latest.current({ type }).then(tell); }, [tell]);
  const hand = useMemo<TableHand>(() => ({ move, setRack, wish, assist }), [move, setRack, wish, assist]);

  const seats = useMemo(() => tableSeats(v, session.cpu ?? [], (id) => {
    if (isCpu(id)) return { name: t('arcade.kit.computer', { n: Number(id.slice(4)) }), avatar: null };
    const p = session.players.find((x) => x.id === id);
    return { name: id === me ? t('games.results.you') : personName(p), avatar: p?.avatarUrl ?? null };
  }), [v, session.cpu, session.players, me, t]);

  // Penalties and tiles put back: everything after what this phone has already told. Whoever opens the table late is not told old news.
  const [told, setTold] = useState(() => v.log.at(-1)?.seq ?? 0);
  const events = useMemo(() => v.log.filter((x) => x.seq > told).map((x) => x.e), [v.log, told]);
  const last = v.log.at(-1)?.seq ?? 0;
  // Every event is heard once, also when several come together.
  const heard = useRef(last);
  useEffect(() => {
    const fresh = v.log.filter((x) => x.seq > heard.current).map((x) => x.e);
    heard.current = last;
    for (const e of fresh) {
      if (e.e === 'penalty') { audio.play('bad'); if (e.seat === v.table.seat) feel('bad'); }
      else if (e.e === 'record') audio.play('good');
    }
  }, [last, v.log, v.table.seat, audio, feel]);
  // Tiles drawn, thrown and laid are no events of the server: they are heard from what changed on the table.
  const pictured = useRef(v.table);
  useEffect(() => {
    const was = pictured.current;
    pictured.current = v.table;
    for (const h of heardBetween(was, v.table)) {
      if (h === 'deal') audio.play('shuffle', { volume: 0.7 });
      else if (h === 'draw') audio.play('draw', { volume: 0.8 });
      else if (h === 'drop') audio.play('drop', { rate: 0.95 + (v.table.version % 5) * 0.025 });
      else { audio.play('lay'); if (was.turn === v.table.seat) feel('hit'); }
    }
  }, [v.table, audio, feel]);
  const over = v.table.status !== 'playing' && v.phase !== 'break';
  const wasOver = useRef(over);
  useEffect(() => {
    if (!over || wasOver.current) return;
    wasOver.current = true;
    const s = shownScores(v.table);
    const best = v.table.config.mode === 'classic' ? Math.max(...s) : Math.min(...s);
    const won = watching || s[v.table.seat] === best;
    audio.play(won ? 'win' : 'lose');
    feel(won ? 'good' : 'heavy');
  }, [over, v.table, watching, audio, feel]);
  const myTurn = !watching && v.table.status === 'playing' && v.table.turn === v.table.seat;
  useEffect(() => { if (myTurn) { audio.play('turn', { volume: 0.5 }); feel('tap'); } }, [myTurn, audio, feel]);
  useTicking(kit, myTurn && session.deadline !== null && v.turnEndsAt !== null ? new Date(v.turnEndsAt).toISOString() : null, offset);
  useEffect(() => {
    if (last === told) return;
    const id = setTimeout(() => setTold(last), 400);
    return () => clearTimeout(id);
  }, [last, told]);

  // ---- talk at the table ----
  const [own, setOwn] = useState<{ id: string; body: string; at: number }[]>([]);
  const [report, setReport] = useState<string | null>(null);
  const person = useOpenPerson();
  const { refetch, data: written } = chat;
  const roomId = snapshot.room.id;
  const writing = useRef<{ body: string; id: string } | null>(null);
  const say = useCallback(async (body: string): Promise<string | null> => {
    if (!online) { setOwn((x) => [...x, { id: newActionId(), body, at: Date.now() }].slice(-50)); return null; }
    // pressing send again after a lost answer never posts a line twice
    if (writing.current?.body !== body) writing.current = { body, id: newActionId() };
    const r = await gamesService.say(roomId, body, writing.current.id);
    if (!r.ok) return r.error.message;
    writing.current = null;
    void refetch();
    return null;
  }, [online, roomId, refetch]);
  const lines = useMemo<TalkLine[]>(() => {
    const mine = { mine: true, name: t('games.results.you'), userId: null, avatar: null };
    return online
      ? (written ?? []).map((m) => (m.mine ? { ...mine, id: String(m.id), body: m.body } : { id: String(m.id), mine: false, name: personName(m.user), userId: m.userId, avatar: m.user?.avatarUrl ?? null, body: m.body }))
      : own.map((m) => ({ ...mine, id: m.id, body: m.body }));
  }, [online, written, own, t]);
  const talk: Talk = {
    lines, say, phrases: sentence(t),
    onPerson: online && person ? (line) => person(written?.find((m) => m.userId === line.userId)?.user ?? line.userId) : null,
    onReport: online ? (line) => setReport(line.userId) : null,
  };
  const said = useMemo(() => (online ? (written ?? []).slice(-12).flatMap((m) => {
    const seat = v.seats.indexOf(m.userId);
    return seat < 0 ? [] : [{ seat: seat as 0 | 1 | 2 | 3, text: m.body, at: Date.parse(m.createdAt) + offset }];
  }) : own.slice(-3).map((m) => ({ seat: v.table.seat, text: m.body, at: m.at }))), [online, written, own, v.seats, v.table.seat, offset]);

  // A computer has no clock of its own: it is shown a full turn from the moment its turn began on this phone. Nobody has one where I have none (practice without a clock).
  const endsAt = session.deadline !== null && v.turnEndsAt !== null ? v.turnEndsAt + offset : 0;
  const turnKey = `${v.table.handNo}:${v.table.turn}:${v.table.status}`;
  const [began, setBegan] = useState(() => ({ key: turnKey, at: Date.now(), none: false }));
  const none = myTurn ? endsAt === 0 : began.none;
  if (began.key !== turnKey || began.none !== none) setBegan({ key: turnKey, at: began.key === turnKey ? began.at : Date.now(), none });
  const cpuTurn = v.table.status === 'playing' && !myTurn && endsAt === 0 && !none && (seats[v.table.turn]?.computer ?? false);

  const state: TableState = {
    view: v.table, watching, seats, code: online ? snapshot.room.code : null, rack,
    turnEndsAt: cpuTurn ? began.at + TURN_MS : endsAt,
    events, openings: v.openings ?? [], eventSeq: last, connected: connection !== 'reconnecting' && connection !== 'closed', said, assist: result,
  };
  const there = v.seats.filter((id) => !isCpu(id) && !v.gone.includes(id) && !v.asleep.includes(id));
  return (
    <OkeySkinProvider>
      <OkeyTable
        state={state} hand={hand} settled={settled} refused={refused}
        pause={v.phase === 'break' ? { ready: me !== null && v.ready.includes(me), waiting: there.filter((id) => !v.ready.includes(id)).length, endsAt: session.deadline === null ? null : Date.parse(session.deadline) + offset } : null}
        onNext={() => send('next')} onBack={me !== null && v.asleep.includes(me) ? () => send('back') : null}
        onLeave={() => onLeave?.()} onSettings={kit.openSettings} talk={talk} effects={kit.options.flair === true && kit.motion}
      />
      {fitting ? null : <TurnHint />}
      {report ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report} /> : null}
      {kit.sheet}
    </OkeySkinProvider>
  );
}
