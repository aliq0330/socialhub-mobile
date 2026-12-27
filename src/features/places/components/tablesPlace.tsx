import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { gameName } from '@/features/games/public';
import { WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView, type WorldBoard } from '@/features/world';
import { ThumbButton } from '@/shared/venue/ThumbButton';

import { freeSeat, spotAt, SPOTS, type GameBoard, type Spot, type Table } from '../engine/spots';
import { useOnce } from '../hooks/useOnce';
import { usePlaceState } from '../hooks/usePlaceState';
import { places } from '../services/placesService';

import { recordText } from '../labels';

import { BoardSheet } from './BoardSheet';
import { TreatSheet, useTreats } from './Treats';

/** From this far an empty table says what it is for; a table with people on it is seen from everywhere. */
const IDLE_RANGE = 5.5;
/** Whoever waits at a machine and goes this far away has given up the place (metres beyond its reach). */
const GONE = 1.5;
const NO_TABLES: readonly Table[] = [];
const NO_BOARD: readonly GameBoard[] = [];

/** Where the counter is, and where the board of the best hangs. */
const COUNTER: Readonly<Record<string, { x: number; z: number; reach: number; y: number }>> = { cafe: { x: 0, z: 4.4, reach: 2.3, y: 2.55 }, 'game-arcade': { x: 11.6, z: 7.9, reach: 2.8, y: 2.7 } };

/**
 * The café and the arcade: every table and machine belongs to one game (docs/PLACES.md §3). Sitting down takes a place at it, a sign over it says who is
 * missing, a full table starts by itself and the game opens over the room; afterwards one is back on the same chair.
 */
export const tablesPlace = (venue: string) =>
  function useTablesPlace(c: PlaceContext): PlaceView {
    const t = useT();
    const spots = SPOTS[venue]!;
    const room = c.room.room.id;
    const [sheet, setSheet] = useState<'none' | 'board' | 'treat'>('none');
    const [busy, setBusy] = useState(false);
    const [waits, setWaits] = useState(false);
    const state = usePlaceState(c, 'tables', places.tables, waits ? 6_000 : 14_000, ['tables']);
    const best = usePlaceState(c, `board:${venue}`, () => places.board(venue), 120_000, []);
    const treat = useTreats(c);
    const tables = state.data ?? NO_TABLES;
    const boards = best.data ?? NO_BOARD;
    const me = c.me.userId;
    const mine = tables.find((x) => x.status === 'waiting' && x.players.includes(me)) ?? null;
    if ((mine !== null) !== waits) setWaits(mine !== null);

    // The game opens once for each match: when the table fills while I wait, or at once when I take the last place.
    const opened = useRef('');
    const open = (game: string) => {
      opened.current = game;
      c.leaveView();
      router.push(ROUTES.gameRoom(game));
    };
    const lastWait = useRef('');
    if (mine) lastWait.current = mine.room;
    const running = tables.find((x) => x.status === 'in_progress' && x.players.includes(me) && x.room === lastWait.current && x.room !== opened.current);
    useOnce(!!running && !c.covered, () => running && open(running.room));

    const self = c.frame?.self ?? null;
    const at = self ? spotAt(spots, self.x, self.z, self.seatId) : null;
    const table = at ? tables.find((x) => x.spot === at.id) : undefined;

    // Getting up and walking away gives the place free.
    const mySpot = mine ? spots.find((s) => s.id === mine.spot) : undefined;
    const away = !!self && !!mySpot && !c.engine?.walkingToSeat && at?.id !== mySpot.id && Math.hypot(self.x - mySpot.x, self.z - mySpot.z) > mySpot.reach + GONE;
    useOnce(away, () => {
      void places.standUp(room).then(state.again);
      c.toast(t('places.tables.gaveUp'));
    });
    const leaving = useRef({ room, waits });
    leaving.current = { room, waits };
    useEffect(() => () => {
      if (leaving.current.waits) void places.standUp(leaving.current.room);
    }, []);

    if (!c.live || !self) return WORLD_PLACE_NOTHING;

    const seatFor = (spot: Spot) => {
      if (spot.seats.length === 0 || (self.seatId && spot.seats.includes(self.seatId))) return;
      const taken = new Set((c.frame?.seats ?? []).filter((s) => s.status !== 'free').map((s) => s.id));
      const seat = freeSeat(spot, c.engine?.layout.seats ?? [], taken, self.x, self.z);
      if (seat) c.engine?.goToSeat(seat);
    };
    const play = async (spot: Spot) => {
      if (busy) return;
      setBusy(true);
      const r = await places.play(room, spot.id);
      setBusy(false);
      state.again();
      if (!r.ok) return c.toast(r.message);
      if (r.value.status === 'in_progress') return open(r.value.room);
      seatFor(spot);
      lastWait.current = r.value.room;
    };
    const start = async (spot: Spot) => {
      setBusy(true);
      const r = await places.start(room, spot.id);
      setBusy(false);
      state.again();
      if (!r.ok) return c.toast(r.message);
      open(r.value);
    };

    const signs: WorldBoard[] = [];
    for (const s of spots) {
      const x = tables.find((y) => y.spot === s.id);
      const near = Math.hypot(s.x - self.x, s.z - self.z);
      const first = boards.find((b) => b.game === s.game)?.rows[0];
      const place = { id: s.id, x: s.x, y: s.y, z: s.z, title: gameName(s.game) };
      if (x?.status === 'in_progress') signs.push({ ...place, note: x.watching > 0 ? t('places.tables.liveWatching', { count: x.watching }) : t('places.tables.live'), tone: 'live' });
      else if (x) signs.push({ ...place, note: t('places.tables.missing', { now: x.players.length, max: x.max }), tone: 'wait' });
      else if (near < IDLE_RANGE) signs.push({ ...place, note: s.metric !== 'wins' && first ? t('places.tables.record', { name: first.name, value: recordText(s.metric, first.value) }) : t('places.tables.free'), tone: 'idle' });
    }
    const counter = COUNTER[venue]!;
    const master = venue === 'cafe' ? boards.map((b) => ({ b, first: b.rows[0] })).filter((x) => x.first) : [];
    if (master.length > 0) signs.push({ id: 'board', x: counter.x, y: counter.y, z: counter.z + 0.6, title: t('places.board.masterTitle'), note: master.map((x) => `${gameName(x.b.game)}: ${x.first!.name}`).join(' · '), tone: 'idle' });

    const atCounter = Math.hypot(counter.x - self.x, counter.z - self.z) < counter.reach;
    const over = c.clock?.expiresAt !== null && c.clock?.expiresAt !== undefined && c.clock.expiresAt <= Date.now();
    const waiting = mine && at && mine.spot === at.id ? mine : null;
    return {
      ownTables: true,
      scene: {
        boards: signs,
        onSelectBoard: (id) => {
          if (id === 'board') return setSheet('board');
          const spot = spots.find((s) => s.id === id);
          if (!spot) return undefined;
          return at?.id === id ? void play(spot) : seatFor(spot);
        },
      },
      actions: (
        <>
          {atCounter ? <ThumbButton icon="cafe" label={t('places.treat.order')} onPress={() => setSheet('treat')} /> : null}
          {waiting && waiting.host === me && waiting.players.length >= waiting.min ? <ThumbButton main icon="play" label={t('places.tables.startWith', { count: waiting.players.length })} disabled={busy} onPress={() => void start(at!)} /> : null}
          {waiting ? <ThumbButton icon="people" label={t('places.tables.missing', { now: waiting.players.length, max: waiting.max })} onPress={() => c.toast(t('places.tables.startsAlone'))} /> : null}
          {at && !waiting && !(over && table?.status !== 'in_progress') ? (
            <ThumbButton
              main
              icon={table?.status === 'in_progress' ? 'eye' : 'gamepad'}
              label={table?.status === 'in_progress' ? (table.players.includes(me) ? t('places.tables.back') : t('places.tables.watch')) : table ? t('places.tables.join', { game: gameName(at.game), now: table.players.length, max: table.max }) : t('places.tables.play', { game: gameName(at.game) })}
              disabled={busy}
              onPress={() => void play(at)}
            />
          ) : null}
        </>
      ),
      overlay: (
        <>
          {treat}
          <BoardSheet venue={venue} boards={boards} visible={sheet === 'board'} onClose={() => setSheet('none')} meId={me} />
          <TreatSheet c={c} venue={venue} visible={sheet === 'treat'} onClose={() => setSheet('none')} />
        </>
      ),
      menu: [
        { key: 'board', icon: 'trophy', label: t(venue === 'cafe' ? 'places.board.title' : 'places.board.records'), onPress: () => setSheet('board') },
        { key: 'treat', icon: 'cafe', label: t('places.treat.order'), onPress: () => setSheet('treat') },
      ],
    };
  };
