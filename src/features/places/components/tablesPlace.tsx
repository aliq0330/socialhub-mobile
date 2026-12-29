import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { isGameOpen, useAppGateStore } from '@/core/appGate';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { gameName } from '@/features/games/public';
import { WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView, type WorldBoard } from '@/features/world';
import { Avatar, Button, Icon, Text } from '@/shared/components';

import { freeSeat, spotAt, SPOTS, type GameBoard, type Spot, type Table } from '../engine/spots';
import { useOnce } from '../hooks/useOnce';
import { usePlaceState } from '../hooks/usePlaceState';
import { places } from '../services/placesService';

import { recordText } from '../labels';

import { BoardSheet } from './BoardSheet';
import { SpotsSheet } from './SpotsSheet';
import { TreatSheet, useTreats } from './Treats';
import { ARCADE_JOB, CAFE_JOB, useBarista } from './useBarista';
import { useArcadeSound } from '../hooks/useArcadeSound';
import { useCafeSound } from '../hooks/useCafeSound';

/** From this far an empty table says what it is for; a table with people on it is seen from everywhere. */
const IDLE_RANGE = 5.5;
/** Whoever waits at a machine and goes this far away has given up the place (metres beyond its reach). */
const GONE = 1.5;
const createStyles = (t: Theme) => ({
  call: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, maxWidth: '100%' as const, padding: 6, borderRadius: 26, backgroundColor: t.colors.hud },
  list: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, maxWidth: '100%' as const, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: t.colors.hud },
  callText: { flexShrink: 1 },
  offer: { gap: 8, maxWidth: '100%' as const, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 24, backgroundColor: t.colors.hud },
  answers: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  onHud: { color: t.colors.onHud },
});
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
    const styles = useStyles(createStyles);
    const { colors } = useTheme();
    const room = c.room.room.id;
    const [sheet, setSheet] = useState<'none' | 'board' | 'treat' | 'spots'>('none');
    const [busy, setBusy] = useState(false);
    const [waits, setWaits] = useState(false);
    const state = usePlaceState(c, 'tables', places.tables, waits ? 6_000 : 14_000, ['tables']);
    const best = usePlaceState(c, `board:${venue}`, () => places.board(venue), 120_000, []);
    const cafe = venue === 'cafe';
    const [music, setMusic] = useState(true);
    const sound = useCafeSound(cafe && music && !c.covered && c.frame !== null);
    const arcadeSound = useArcadeSound(!cafe && music && !c.covered && c.frame !== null);
    const job = cafe ? CAFE_JOB : ARCADE_JOB;
    const barista = useBarista(c, true, (s) => {
      if (cafe) return s === 'cup' || s === 'steam' || s === 'bell' ? sound(s) : undefined;
      // the hall is large and loud: what happens at the counter is heard near it
      const me = c.frame?.self;
      const share = me ? Math.max(0, 1 - Math.hypot(me.x - job.counter.start.x, me.z - job.counter.start.z) / 9) : 0;
      return share > 0 && (s === 'cup' || s === 'pop' || s === 'pour') ? arcadeSound(s, share) : undefined;
    }, job);
    const treat = useTreats(c, barista);
    const tables = state.data ?? NO_TABLES;
    // A game that is closed has no table: its sign and its place in the list go, and come back with it. One where a match runs stays until it ends.
    const gate = useAppGateStore((s) => s.config);
    const offered = (game: string) => isGameOpen(gate, game);
    const spots = SPOTS[venue]!.filter((s) => offered(s.game) || tables.some((x) => x.spot === s.id && x.status === 'in_progress'));
    const boards = (best.data ?? NO_BOARD).filter((b) => offered(b.game));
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
    // On the way to a chair the tables one walks past are not "here": their button would take a place at the wrong game.
    const at = self && !c.engine?.walkingToSeat ? spotAt(spots, self.x, self.z, self.seatId) : null;
    const table = at ? tables.find((x) => x.spot === at.id) : undefined;

    /** The table I am on my way to join. */
    const wanted = useRef<string | null>(null);
    const arrived = !!at && at.id === wanted.current && !!self?.seatId;
    useOnce(arrived, () => {
      wanted.current = null;
      const spot = spots.find((s) => s.id === at?.id);
      if (spot && table?.status === 'waiting') void play(spot);
    });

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

    const musicItem = { key: 'music', icon: music ? ('volume-off' as const) : ('music' as const), label: t(cafe ? (music ? 'places.barista.mute' : 'places.barista.unmute') : music ? 'places.arcadeBar.mute' : 'places.arcadeBar.unmute'), onPress: () => setMusic((m) => !m) };
    /** The game of the café against the computer, at once; one comes back to the same chair. */
    const practise = (game: string) => {
      barista.answered();
      c.leaveView();
      router.push({ pathname: '/games/solo/[gameId]', params: { gameId: game, now: '1' } });
    };
    if (!self) return WORLD_PLACE_NOTHING;
    if (!c.live) return { scene: { crew: barista.crew }, menu: [musicItem] };

    const seatFor = (spot: Spot) => {
      if (spot.seats.length === 0) return void c.engine?.goNear(spot.x, spot.z, spot.reach);
      if ((self.seatId && spot.seats.includes(self.seatId))) return undefined;
      const taken = new Set((c.frame?.seats ?? []).filter((s) => s.status !== 'free').map((s) => s.id));
      const seat = freeSeat(spot, c.engine?.layout.seats ?? [], taken, self.x, self.z);
      if (seat) c.engine?.goToSeat(seat);
      return undefined;
    };
    const play = async (spot: Spot) => {
      if (busy) return;
      if (c.ghost) return c.toast(t('multiplayer.watch.noBody'));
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

    // To a table where somebody waits: there, on the chair and into the game with one tap.
    /** A machine without chairs is joined from afar only for its last place: the game starts at once then, and nobody has to stand at it. */
    const reachable = (spot: Spot, x: Table) => spot.seats.length > 0 || at?.id === spot.id || x.players.length + 1 >= x.max;
    const join = (spot: Spot) => {
      if (c.ghost || at?.id === spot.id || spot.seats.length === 0) return void play(spot);
      wanted.current = spot.id;
      seatFor(spot);
    };

    const signs: WorldBoard[] = [];
    for (const s of spots) {
      const x = tables.find((y) => y.spot === s.id);
      const near = Math.hypot(s.x - self.x, s.z - self.z);
      const first = boards.find((b) => b.game === s.game)?.rows[0];
      const place = { id: s.id, x: s.x, y: s.y, z: s.z, title: gameName(s.game) };
      if (x?.status === 'in_progress') signs.push({ ...place, note: x.watching > 0 ? t('places.tables.liveWatching', { count: x.watching }) : t('places.tables.live'), tone: 'live' });
      else if (x) signs.push({ ...place, note: t('places.tables.missing', { now: x.players.length, max: x.max }), tone: 'wait' });
      // who sits looks at the room, not at the names of tables
      else if (near < IDLE_RANGE && !self.seatId) signs.push({ ...place, note: s.metric !== 'wins' && first ? t('places.tables.record', { name: first.name, value: recordText(s.metric, first.value) }) : t('places.tables.free'), tone: 'idle' });
    }
    const counter = COUNTER[venue]!;
    const master = venue === 'cafe' ? boards.map((b) => ({ b, first: b.rows[0] })).filter((x) => x.first) : [];
    if (master.length > 0) signs.push({ id: 'board', x: counter.x, y: counter.y, z: counter.z + 0.6, title: t('places.board.masterTitle'), note: master.map((x) => `${gameName(x.b.game)}: ${x.first!.name}`).join(' · '), tone: 'idle' });

    const atCounter = Math.hypot(counter.x - self.x, counter.z - self.z) < counter.reach;
    const over = c.clock?.expiresAt !== null && c.clock?.expiresAt !== undefined && c.clock.expiresAt <= Date.now();
    const waiting = mine && at && mine.spot === at.id ? mine : null;
    const calling = mine || over || at || c.ghost ? null : (tables.find((x) => x.status === 'waiting' && x.players.length < x.max && !x.players.includes(me)) ?? null);
    const caller = calling ? c.present.find((p) => p.userId === calling.host) : undefined;
    const callSpot = calling ? spots.find((s) => s.id === calling.spot) : undefined;
    return {
      ownTables: true,
      banner: calling && caller && callSpot ? (
        <View style={styles.call} accessibilityLiveRegion="polite">
          <Avatar name={caller.displayName} userId={caller.userId} size={36} />
          <View style={styles.callText}>
            <Text variant="captionStrong" numberOfLines={1} style={styles.onHud}>{t('places.tables.calls', { name: caller.displayName })}</Text>
            <Text variant="caption" numberOfLines={1} style={styles.onHud}>{gameName(calling.game)} · {calling.players.length}/{calling.max}</Text>
          </View>
          {reachable(callSpot, calling) ? <Button compact label={t('places.tables.sitWith')} disabled={busy} onPress={() => join(callSpot)} /> : null}
        </View>
      ) : barista.lonely && offered('okey') && !mine && !over && !c.ghost ? (
        <View style={styles.offer} accessibilityLiveRegion="polite">
          <Text variant="captionStrong" style={styles.onHud}>{t('places.barista.offerCard')}</Text>
          <View style={styles.answers}>
            <Button compact label={t('places.barista.play')} onPress={() => practise('okey')} />
            <Button compact variant="secondary" label={t('places.barista.later')} onPress={barista.answered} />
          </View>
        </View>
      ) : over || at || mine || c.ghost ? null : (
        <Pressable style={styles.list} onPress={() => setSheet('spots')} accessibilityRole="button">
          <Icon name="gamepad" size={17} color={colors.onHud} />
          <Text variant="captionStrong" numberOfLines={1} style={styles.onHud}>{t(venue === 'cafe' ? 'places.tables.findTable' : 'places.tables.findMachine')}</Text>
        </Pressable>
      ),
      scene: {
        boards: signs,
        crew: barista.crew,
        onSelectBoard: (id) => {
          if (id === job.id) return c.ghost ? undefined : setSheet('treat');
          if (id === 'board') return setSheet('board');
          const spot = spots.find((s) => s.id === id);
          if (!spot) return undefined;
          const x = tables.find((y) => y.spot === id && y.status === 'waiting');
          return x && !x.players.includes(me) && reachable(spot, x) ? join(spot) : at?.id === id ? void play(spot) : seatFor(spot);
        },
      },
      actions: [
        ...(waiting && waiting.host === me && waiting.players.length >= waiting.min ? [{ key: 'start', main: true, icon: 'play' as const, label: t('places.tables.startWith', { count: waiting.players.length }), disabled: busy, onPress: () => void start(at!) }] : []),
        ...(at && !c.ghost && !waiting && !(over && table?.status !== 'in_progress') ? [{
          key: 'play',
          main: true,
          icon: table?.status === 'in_progress' ? ('eye' as const) : venue === 'cafe' ? ('tiles' as const) : ('gamepad' as const),
          label: table?.status === 'in_progress' ? (table.players.includes(me) ? t('places.tables.back') : t('places.tables.watch')) : table ? t('places.tables.join') : t('places.tables.play'),
          disabled: busy,
          onPress: () => void play(at),
        }] : []),
        ...(waiting ? [{ key: 'waiting', icon: 'crowd' as const, label: t('places.tables.waiting', { now: waiting.players.length, max: waiting.max }), onPress: () => c.toast(t('places.tables.startsAlone')) }] : []),
        ...((atCounter || (!cafe && !!self.seatId && !!job.counter.serve[self.seatId])) && !c.ghost ? [{ key: 'treat', icon: 'cup' as const, label: t('places.treat.order'), onPress: () => setSheet('treat') }] : []),
      ],
      overlay: (
        <>
          {treat}
          <BoardSheet venue={venue} boards={boards} visible={sheet === 'board'} onClose={() => setSheet('none')} meId={me} />
          <SpotsSheet
            venue={venue}
            spots={spots}
            tables={tables}
            visible={sheet === 'spots'}
            closed={over}
            onClose={() => setSheet('none')}
            onPick={(spot) => {
              setSheet('none');
              const x = tables.find((y) => y.spot === spot.id && y.status === 'waiting');
              if (x && !x.players.includes(me) && reachable(spot, x)) return join(spot);
              if (tables.some((y) => y.spot === spot.id && y.status === 'in_progress')) return void play(spot);
              return seatFor(spot);
            }}
          />
          <TreatSheet c={c} venue={venue} visible={sheet === 'treat'} onClose={() => setSheet('none')} />
        </>
      ),
      menu: [
        { key: 'spots', icon: 'gamepad', label: t(venue === 'cafe' ? 'places.tables.allTables' : 'places.tables.allMachines'), onPress: () => setSheet('spots') },
        { key: 'board', icon: 'trophy', label: t(venue === 'cafe' ? 'places.board.title' : 'places.board.records'), onPress: () => setSheet('board') },
        ...(c.ghost ? [] : [{ key: 'treat', icon: 'cafe' as const, label: t('places.treat.order'), onPress: () => setSheet('treat') }]),
        ...(cafe && !c.ghost && offered('okey') ? [{ key: 'practise', icon: 'gamepad' as const, label: t('places.barista.practise'), onPress: () => practise('okey') }] : []),
        musicItem,
      ],
    };
  };
