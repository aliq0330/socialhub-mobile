import { LinearGradient } from 'expo-linear-gradient';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View, useWindowDimensions, type GestureResponderEvent, type PointerEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { Button, Icon, Sheet, Text, type IconName } from '@/shared/components';

import type { Rack } from '../engine/assist.ts';

import { groundTile, shownScores } from '../engine/view.ts';
import type { OkeyTheme } from '../themes.ts';
import { laidBetween } from '../client/heard.ts';
import { planOpening, type OpeningPlan } from '../client/opening.ts';
import { zoneAt, zoneRect, type Zone } from '../client/zones.ts';
import type { GameOptions } from '../../../kit/options';
import { tiles3 } from '../client/model3d.ts';
import { camOf, fieldOf, seenLayout, table3 } from '../client/view3d.ts';
import type { TableHand, TableState } from '../client/table.ts';
import { addPlans, allPlans, groupsOfRack, islekTiles, nearestEmpty, openableGroups, planAutoAdd, readyGroups, slotSpot, throwCosts } from '../client/rackModel.ts';
import { boardOf, dropTarget, type Drop } from '../client/board.ts';
import { tableLayout } from '../client/tableLayout.ts';
import type { Rect, Rel, TableLayout } from '../client/tableLayout.ts';
import type { TileId } from '../engine/tiles.ts';
import { leftoverPoints } from '../engine/tiles.ts';
import type { Seat } from '../engine/types.ts';
import { TURN_MS } from '../engine/types.ts';
import { MELD_OWNER, SIGN, TILE_INK } from './art.ts';
import { Blink } from './Blink.tsx';
import { DrawTile } from './DrawTile.tsx';
import { FIRE_MS, FLY_MS, Fire, Flames, Opening, SHOUT_MS, Shout } from './Effects.tsx';
import { MeldTargets } from './MeldsView.tsx';
import { OkeyTile, TileBack } from './OkeyTile.tsx';
import { OkeyIcon, type OkeyIconName } from './OkeyIcon.tsx';
import { Person } from './Person.tsx';
import { GrowingCloth, NameBar, NameBubble, PointsBalloon, RuleChip, TileKey, TurnBar } from './PlusParts.tsx';
import { RackView, type Over } from './RackView.tsx';
import { ScoreBoard } from './ScoreBoard.tsx';
import { useOkeyTheme, useThemed } from './skin.ts';
import { Table3D } from './Table3D.tsx';
import { TableCloth } from './TableCloth.tsx';
import { Trail, type TrailHandle } from './Trail.tsx';
import { useNow } from './useNow.ts';

interface Props {
  hand: TableHand;
  state: TableState;
  /** The menu opens under its button. */
  onMenu: (at: { right: number; top: number }) => void;
  onChat: () => void;
  onAssist: () => void;
  onSeat: (seat: Seat) => void;
  /** The trail of the finger, the flames and the flying tiles are wanted (settings, quality, reduced motion). */
  effects: boolean;
  /** The 3D table is chosen: the settings of its picture. */
  deep: GameOptions | null;
  motion: boolean;
  /** Somebody wrote something I have not seen. */
  unread: boolean;
}

const abs = (r: Rect) => ({ position: 'absolute' as const, left: r.x, top: r.y, width: r.w, height: r.h });

/** Tile that pops in when `tileKey` changes (a new discard lands on the ground). */
function Pop({ tileKey, children }: { tileKey: number | string; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    v.setValue(0.4);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 5, tension: 160 }).start();
  }, [tileKey, v]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}

interface Opened { plan: OpeningPlan; grid: TableLayout['grid']; id: number; /** What I opened with, the first time. */ shout: string | null }
/** A line over the cloth. Every new one brings its own time, kept in one place: nothing else that happens at the table may keep it standing. */
interface Banner { text: string; ms: number; /** About the tile taken from the left: gone as soon as that is settled. */ taken?: boolean }
interface Confirm { title: string; body: string; go: string; run: () => void }

/**
 * The landscape Okey table, laid out by `client/tableLayout.ts`. Classic never moves: when the
 * turn changes only light and colour change. In 101 the name bars make room on my turn for the clock, the four buttons and a larger cloth;
 * the rack, the piles and the thrown tiles stay where they are.
 */
export function TableView({ hand: session, state, onMenu, onChat, onAssist, onSeat, effects, deep, motion, unread }: Props) {
  const t = useT();
  const styles = useThemed(createStyles);
  const a = useOkeyTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { view, seats, rack } = state;
  const [selected, setSelected] = useState<TileId | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const { mode: rules, assisted } = view.config;
  const watching = state.watching;
  const clockOn = state.turnEndsAt > 0;
  const now = useNow(true, clockOn ? 250 : 1000);

  const mine = !watching && view.turn === view.seat && view.status === 'playing';
  const { left, right, top, bottom } = insets;
  const flat = useMemo(() => tableLayout(width, height, { left, right, top, bottom }, { mode: rules, assisted, watching, turn: mine }), [width, height, left, right, top, bottom, rules, assisted, watching, mine]);
  // The 3D table: the same layout, seen from my chair. Until its picture is there, and where it cannot be drawn, the table is flat.
  const [picture, setPicture] = useState<'loading' | 'ready' | 'failed'>('loading');
  const wants3 = deep !== null && picture !== 'failed';
  const world = useMemo(() => {
    if (!wants3) return null;
    const of = (turn: boolean) => tableLayout(width, height, { left, right, top, bottom }, { mode: rules, assisted: assisted || watching, watching: false, turn });
    const cloth = of(true);
    const table = table3(cloth, of(false));
    return { cloth, table, field: fieldOf(table, cloth) };
  }, [wants3, width, height, left, right, top, bottom, rules, assisted, watching]);
  const solid = world !== null && picture === 'ready';
  const L = useMemo(() => (world && solid ? seenLayout(world.table, world.cloth, flat) : flat), [world, solid, flat]);
  const cam = world ? camOf(world.table, flat) : null;
  // while the camera moves, what is written on the table waits
  const [still, setStill] = useState(cam);
  useEffect(() => {
    const h = setTimeout(() => setStill(cam), motion ? 620 : 0);
    return () => clearTimeout(h);
  }, [cam, motion]);
  const steady = !solid || still === cam;
  // Groups that are laid fly to the cloth, mine from their places on the rack (as it was a moment ago), the others' from their bars.
  const [past, setPast] = useState<{ view: typeof view; rack: Rack; opening: Opened | null; flown: ReadonlySet<number> }>({ view, rack, opening: null, flown: new Set() });
  if (past.view !== view || past.rack !== rack) {
    const fresh = effects ? laidBetween(past.view, view) : [];
    const by = fresh[0]?.owner;
    const plan = by === undefined ? null : planOpening(L, view.melds, fresh, past.rack, ((by - view.seat + 4) % 4) as Rel, FLY_MS);
    const first = plan && !watching && by === view.seat && past.view.opened[view.seat] !== true ? state.openings[view.seat] ?? null : null;
    setPast({ view, rack, opening: plan ? { plan, grid: L.grid, id: view.version, shout: first && (first.pairs ? `${first.total}×2` : String(first.total)) } : past.opening, flown: plan ? new Set([...past.flown, ...plan.flights.map((f) => f.id)]) : past.flown });
  }
  const opening = past.opening && past.opening.grid === L.grid ? past.opening : null;
  const flying = useMemo(() => new Set(opening?.plan.flights.map((f) => f.id)), [opening]);
  const [shouted, setShouted] = useState<string | null>(null);
  const openedId = opening?.id;
  useEffect(() => {
    if (!opening) return undefined;
    const { shout } = opening;
    const timers = [setTimeout(() => setPast((x) => (x.opening?.id === opening.id ? { ...x, opening: null } : x)), opening.plan.ends + 900)];
    if (shout) timers.push(setTimeout(() => setShouted(shout), opening.plan.ends + 120));
    return () => { for (const h of timers) clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [openedId]);
  useEffect(() => {
    if (shouted === null) return undefined;
    const h = setTimeout(() => setShouted(null), SHOUT_MS);
    return () => clearTimeout(h);
  }, [shouted]);
  // A throw that cost: its tile burns where it lies.
  const [fire, setFire] = useState<{ rel: Rel; points: number; id: number } | null>(null);
  const trail = useRef<TrailHandle>(null);
  // A tile that left the hand (thrown, laid down) cannot stay selected.
  useEffect(() => { if (selected !== null && !view.hand.includes(selected)) setSelected(null); }, [view, selected]);

  useEffect(() => {
    if (!banner) return undefined;
    const h = setTimeout(() => setBanner(null), banner.ms);
    return () => clearTimeout(h);
  }, [banner]);

  // A short banner for penalties and a tile put back (everyone at the table sees what happened).
  useEffect(() => {
    let text: string | null = null;
    for (const e of state.events) {
      if (effects && e.e === 'penalty' && (e.reason === 'islek' || e.reason === 'okey_throw')) setFire({ rel: ((e.seat - view.seat + 4) % 4) as Rel, points: e.points, id: state.eventSeq });
      if (e.e === 'penalty') text = t(`okey.toast.penalty.${e.reason}` as 'okey.toast.penalty.fed', { name: seats[e.seat]?.name ?? '', points: e.points });
      else if (e.e === 'okeyTaken') text = t('okey.toast.okeyTaken', { name: seats[e.seat]?.name ?? '' });
      else if (e.e === 'record') text = t('okey.toast.record', { name: seats[e.seat]?.name ?? '' });
      else if (e.e === 'takeBack' && e.ground && e.seat === view.seat) text = t('okey.toast.groundBack');
    }
    if (text) setBanner({ text, ms: 3200 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.eventSeq]);

  useEffect(() => {
    if (!fire) return undefined;
    const h = setTimeout(() => setFire(null), FIRE_MS);
    return () => clearTimeout(h);
  }, [fire]);

  // the tile I took from the ground must be used: said once in full, the short words stay beside the cloth
  const took = view.config.mode === 'e101' && !watching && view.turn === view.seat && view.fromGround !== null && view.hand.includes(view.fromGround);
  useEffect(() => {
    if (took) setBanner({ text: t('okey.table.hintUseTaken'), ms: 4200, taken: true });
    else setBanner((b) => (b?.taken ? null : b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [took]);

  const me = view.seat;
  const scores = shownScores(view);
  const drawing = mine && view.phase === 'draw';
  const acting = mine && view.phase === 'act';
  const [lifted, setLifted] = useState(false);
  // told to draw first, and did
  useEffect(() => { if (!drawing) setBanner((b) => (b?.text === t('okey.toast.drawFirst') ? null : b)); }, [drawing, t]);
  const ground = groundTile(view);
  const is101 = view.config.mode === 'e101';
  const opened = view.opened[me] === true;
  const byPairs = view.openedByPairs[me] === true;
  const open = is101 ? openableGroups(rack, view.okey) : null;
  const clockFrac = clockOn ? Math.max(0, Math.min(1, (state.turnEndsAt - now) / TURN_MS)) : null;
  const seatOf = (rel: Rel): Seat => (((me + rel) % 4) as Seat);
  // opened with runs/sets: more pairs may be laid once somebody has opened with pairs; a pair opener may always lay more
  const tablePairs = view.melds.some((m) => m.meld.kind === 'pair');
  const takenInHand = view.fromGround !== null && view.hand.includes(view.fromGround);
  const draw = (from: 'pile' | 'discard', slot: number | null = null) => {
    if (!drawing) return;
    if (from === 'discard' && ground === null) return;
    session.wish(slot);
    session.move({ t: 'draw', from });
  };
  /** A tile dragged from the pile or from the left: over my rack it is drawn into the nearest free place, anywhere else it goes back. */
  const drawTo = (from: 'pile' | 'discard', p: { x: number; y: number }) => {
    const r = L.rack;
    if (p.x < r.x - 12 || p.x > r.x + r.w + 12 || p.y < r.y - 14) return null;
    const slot = nearestEmpty(rack, L.metrics, p.x - r.x, p.y - r.y);
    if (slot < 0) return null;
    const to = slotSpot(L.metrics, slot);
    return { at: { x: r.x + to.x, y: r.y + to.y }, put: () => draw(from, slot) };
  };
  // a table with the helper says so before a throw that costs 101 (not while the tile from the ground still has to be used: that is refused anyway)
  const warned = (id: TileId) => (assisted && !takenInHand ? throwCosts(view, id) : null);
  const say = (text: string) => setBanner({ text, ms: 3200 });
  const throwTile = (id: TileId) => {
    if (drawing) say(t('okey.toast.drawFirst'));
    if (!acting) return;
    setSelected(null);
    const run = () => session.move({ t: 'discard', tile: id });
    const cost = warned(id);
    if (cost) setConfirm({ title: t(cost === 'okey' ? 'okey.confirm.okeyTitle' : 'okey.confirm.islekTitle'), body: t(cost === 'okey' ? 'okey.confirm.okeyBody' : 'okey.confirm.islekBody'), go: t('okey.confirm.throwGo'), run });
    else run();
  };
  // ---- 101 actions ----
  const attemptSeries = () => {
    if (!acting || !open || byPairs) return;
    const valid = open.groups;
    const all = groupsOfRack(rack).filter((g) => g.length >= 3);
    if (opened) { if (valid.length === 0) say(t('okey.toast.groupFirst')); else session.move({ t: 'open', groups: valid }); return; }
    const usesTaken = view.fromGround === null || valid.flat().includes(view.fromGround);
    if (valid.length > 0 && open.points >= view.limit.points && usesTaken) { session.move({ t: 'open', groups: valid }); return; }
    if (all.length === 0) { say(t('okey.toast.groupFirst')); return; }
    setConfirm({ title: t('okey.confirm.wrongOpenTitle'), body: t('okey.confirm.wrongOpenPoints', { points: open.points, limit: view.limit.points }), go: t('okey.confirm.wrongOpenGo'), run: () => session.move({ t: 'open', groups: valid.length ? valid : all }) });
  };
  const attemptPairs = () => {
    if (!acting || !open || (opened && !byPairs && !tablePairs)) return;
    const valid = open.pairs;
    const twos = groupsOfRack(rack).filter((g) => g.length === 2);
    if (opened) { if (valid.length === 0) say(t('okey.toast.pairsFirst')); else session.move({ t: 'openPairs', pairs: valid }); return; }
    const usesTaken = view.fromGround === null || valid.flat().includes(view.fromGround);
    if (valid.length >= view.limit.pairs && usesTaken) { session.move({ t: 'openPairs', pairs: valid }); return; }
    if (twos.length === 0) { say(t('okey.toast.pairsFirst')); return; }
    setConfirm({ title: t('okey.confirm.wrongOpenTitle'), body: t('okey.confirm.wrongOpenPairs', { count: valid.length, limit: view.limit.pairs }), go: t('okey.confirm.wrongOpenGo'), run: () => session.move({ t: 'openPairs', pairs: valid.length ? valid : twos }) });
  };
  const attemptTakeBack = () => {
    if (!acting) return;
    if (view.laid) { setConfirm({ title: t('okey.confirm.takeBackTitle'), body: t('okey.confirm.takeBackBody'), go: t('okey.confirm.takeBackGo'), run: () => session.move({ t: 'takeBack' }) }); return; }
    if (!takenInHand) return;
    const run = () => session.move({ t: 'takeBack' });
    if (view.config.strict) setConfirm({ title: t('okey.action.putBack'), body: t('okey.confirm.putBackBody'), go: t('okey.confirm.putBackGo'), run });
    else run();
  };
  const attemptAdd = () => {
    if (!acting || !opened) return;
    const plan = planAutoAdd(view);
    if (plan.length === 0) { say(t('okey.toast.nothingToAdd')); return; }
    for (const a of plan) session.move(a);
    setSelected(null);
  };

  const islek = acting ? islekTiles(view) : undefined;
  const canAdd = acting && selected !== null && opened && is101;
  // Where tiles fit glows on assisted tables: of the one under the finger or the chosen one, else of all of mine.
  const [carried, setCarried] = useState<{ tile: TileId; over: Drop | null; zone: Zone | null } | null>(null);
  const mayAdd = acting && opened && is101;
  const inHand = carried?.tile ?? selected;
  const aims = useMemo(() => (!mayAdd || !view.config.assisted ? [] : inHand === null ? allPlans(view) : addPlans(view, inHand)), [mayAdd, view, inHand]);
  const addTo = (meld: number, tile: TileId | null = selected) => { if (tile !== null) { session.move({ t: 'add', tile, meld }); setSelected(null); } };
  const onPlace = (meld: number, tile?: TileId) => { if (selected === null) setSelected(tile ?? null); else addTo(meld); };
  const plansOf = (tile: TileId) => boardOf(view.melds, L.grid as NonNullable<typeof L.grid>, addPlans(view, tile));
  /** The place on the cloth under a carried tile, for whoever may add. `p` from the rack's corner. */
  const target = (tile: TileId, p: { x: number; y: number }) => (mayAdd && L.grid ? dropTarget(plansOf(tile), { x: L.rack.x + p.x, y: L.rack.y + p.y }) : null);
  /** The tile I took from the left may go back there as long as nothing was laid with it. */
  const mayReturn = (tile: TileId) => acting && is101 && !view.laid && tile === view.fromGround;
  /** Where a tile let go here (from the rack's corner) would end: at the sides of the table, or on a group. */
  const under = (tile: TileId, p: { x: number; y: number }): { zone: Zone | null; to: Drop | null } => {
    if (!acting) return { zone: null, to: null };
    const at = { x: L.rack.x + p.x, y: L.rack.y + p.y };
    const back = mayReturn(tile);
    const inside = zoneAt(L, at, back, 0);
    const to = inside ? null : target(tile, p);
    return { zone: inside ?? (to?.fits ? null : zoneAt(L, at, back)), to };
  };
  const onCarry = (tile: TileId, p: { x: number; y: number } | null) => {
    if (effects) { if (p) trail.current?.move(L.rack.x + p.x, L.rack.y + p.y, L.metrics.tileH * 0.6); else trail.current?.up(); }
    if (p === null) { setCarried(null); return; }
    const { zone, to } = under(tile, p);
    const over = assisted && to?.fits ? to : null;
    setCarried((was) => (was?.tile === tile && was.zone === zone && was.over?.id === over?.id && was.over?.rect.x === over?.rect.x ? was : { tile, over, zone }));
  };
  const middleOf = (r: Rect) => ({ x: r.x + r.w / 2 - L.rack.x, y: r.y + r.h / 2 - L.rack.y });
  const overTable = (tile: TileId, p: { x: number; y: number }): Over => {
    // over the table before a tile was drawn: it goes home and the two places to draw from are named
    if (drawing) { say(t('okey.toast.drawFirst')); return 'home'; }
    const { zone, to } = under(tile, p);
    if (zone === 'back') {
      if (view.config.strict) { attemptTakeBack(); return 'home'; }
      return { middle: middleOf(L.discard[3]), put: attemptTakeBack };
    }
    if (zone === 'throw') {
      if (warned(tile)) { throwTile(tile); return 'home'; }
      return { middle: middleOf(L.discard[0]), put: () => throwTile(tile) };
    }
    // nothing is thrown by accident: over the empty cloth a tile goes home
    if (!to) return 'home';
    if (to.fits) return { middle: middleOf(to.rect), put: () => addTo(to.id, tile) };
    // a wrong try on a table without the helper is judged as one, and the tile goes home at once; what fits nowhere is no try
    if (!assisted && addPlans(view, tile).length > 0) addTo(to.id, tile);
    else say(t('okey.err.cannot_add'));
    return 'home';
  };
  const playing = view.status === 'playing';
  const fitting = acting && opened && assisted ? planAutoAdd(view).length : 0;
  const hint = !playing ? t('okey.table.handOver')
    : !mine ? t('okey.table.waiting', { name: seats[view.turn]?.name ?? '' })
    : !is101 ? (drawing ? t('okey.table.hintDraw') : t('okey.table.hintThrow'))
    : drawing ? t('okey.table.turnDraw')
    : takenInHand ? t('okey.table.turnUse')
    : fitting > 0 ? t('okey.table.turnAdd', { n: fitting })
    : t('okey.table.turnThrow');
  const helper = assisted && !watching;
  // two places for what this table plays by: what is out of the ordinary comes first (all of it stands on the score card)
  const special = [...(view.config.fold ? [{ key: 'fold', text: t('okey.badge.fold') }] : []), ...(view.config.strict ? [{ key: 'strict', text: t('okey.badge.strict') }] : []), ...(view.config.record ? [{ key: 'record', text: t('okey.badge.record') }] : [])];
  const rulePlates = [...special.slice(0, 2), { key: 'assist', text: t(assisted ? 'okey.badge.assisted' : 'okey.badge.plain') }, { key: 'nofold', text: t('okey.badge.nofold') }].slice(0, 2).sort((a, b) => (a.key === 'assist' ? -1 : b.key === 'assist' ? 1 : 0));
  const ruleTexts = [
    { key: 'team', text: t(view.config.team ? 'okey.badge.team' : 'okey.badge.single') },
    ...rulePlates,
    { key: 'hand', text: t('okey.badge.hand', { no: view.handNo, total: view.config.hands }) },
  ];
  const ready = !watching && assisted ? readyGroups(rack, view.okey) : [];
  // the finger leaves its trail wherever it goes; touches are only watched, never taken
  const follow = useCallback((e: GestureResponderEvent) => { trail.current?.move(e.nativeEvent.pageX, e.nativeEvent.pageY); }, []);
  const gone = useCallback(() => { trail.current?.up(); }, []);
  const watch = !effects ? null : Platform.OS === 'web'
    ? { onPointerMove: (e: PointerEvent) => { if (e.nativeEvent.buttons > 0) { if (!carried) trail.current?.move(e.nativeEvent.pageX, e.nativeEvent.pageY); } else gone(); } }
    : { onTouchStart: follow, onTouchMove: follow, onTouchEnd: gone, onTouchCancel: gone };
  const throwZone = acting && carried ? zoneRect(L, 'throw') : null;
  const backZone = carried && mayReturn(carried.tile) ? zoneRect(L, 'back') : null;
  const things = useMemo(() => (world ? tiles3(world.table, world.cloth, view, { hidden: flying, landed: past.flown, lifted: lifted && drawing ? ground : null }) : []), [world, view, flying, past.flown, lifted, drawing, ground]);
  return (
    <View collapsable={false} style={styles.table} {...watch}>
      {world && cam && deep ? (
        <Table3D table={world.table} field={world.field} tiles={things} cam={cam} racks={!L.turn} hand={view.handNo} options={deep} motion={motion} label={t('okey.table.picture')}
          onReady={() => setPicture('ready')} onFail={() => setPicture('failed')} />
      ) : null}
      {solid ? null : <TableCloth layout={L} />}
      {L.grid && !solid ? <GrowingCloth melds={view.melds} grid={L.grid} aims={aims} hidden={flying} /> : null}
      {throwZone ? <ZonePlace rect={throwZone} over={carried?.zone === 'throw'} tint={[SIGN.drop, SIGN.dropFill, SIGN.dropOver]} /> : null}
      {backZone ? <ZonePlace rect={backZone} over={carried?.zone === 'back'} tint={[SIGN.back, SIGN.backFill, SIGN.backOver]} /> : null}
      {solid ? null : ([0, 1, 2, 3] as Rel[]).map((rel) => <Discards key={rel} pile={rel === 3 && lifted && drawing ? (view.discards[seatOf(rel)] ?? []).slice(0, -1) : view.discards[seatOf(rel)] ?? []} rel={rel} rect={L.discard[rel]} fan={is101 ? 1 : 3} okey={view.okey} />)}
      {solid ? null : <View style={abs(L.indicator)} pointerEvents="none">
        {is101 ? null : <LinearGradient colors={[...a.rack.body]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.frame}><View style={styles.frameIn} /></LinearGradient>}
        <OkeyTile id={view.indicator} okey={view.okey} box={L.indicator} />
      </View>}
      {solid ? null : <View style={abs(L.pile)} pointerEvents="none">
        {Array.from({ length: Math.min(4, Math.ceil(view.pileCount / 5)) }, (_, i, all = Math.min(4, Math.ceil(view.pileCount / 5))) => (
          <View key={i} style={{ position: 'absolute', left: (all - 1 - i) * 1.5, top: (all - 1 - i) * 2.5 }}><TileBack box={L.pile} /></View>
        ))}
      </View>}

      {/* words under the tiles beside the cloth */}
      {L.indicatorLabel ? <Label rect={L.indicatorLabel} text={t('okey.table.indicator')} /> : null}
      {L.pileLabel ? <Label rect={L.pileLabel} text={t('okey.table.deck')} /> : null}

      {/* how many are left in the pile; the tiles I may take lie over the rack (`DrawTile`) */}
      <View pointerEvents="none" accessible accessibilityLabel={t('okey.table.pile', { count: view.pileCount })} style={[abs(L.pile), styles.centre, steady ? null : styles.waits]}>
        {drawing ? <Blink strong /> : null}
        <View style={[styles.pileCount, is101 && styles.pileCountLow]}><Text variant="caption" maxFontSizeMultiplier={1} style={styles.pileText}>{view.pileCount}</Text></View>
      </View>
      {drawing && ground !== null && steady ? <View pointerEvents="none" style={abs(L.discard[3])}><Blink strong /></View> : null}

      {/* where I throw: drag a tile up, or choose one and tap here */}
      {watching ? null : <DropPlace rect={L.drop} on={acting && steady} chosen={mine && selected !== null} empty={(view.discards[me]?.length ?? 0) === 0} label={is101 ? null : t('okey.table.throwHere')}
        action={t('okey.action.throw')} onPress={() => { if (selected !== null) throwTile(selected); }} />}

      {/* everybody at the table; in 101 their bars make room for my turn */}
      {([0, 1, 2, 3] as Rel[]).map((rel) => {
        const seat = seatOf(rel);
        const bubble = tableBubbles(state, seat, now);
        const active = view.turn === seat && playing;
        const tint = MELD_OWNER[seat] ?? MELD_OWNER[0] as string;
        if (!L.names) return (
          <Person key={`p${rel}`} seat={seats[seat]} place={L.people[rel]} score={scores[seat] ?? 0} tiles={rel === 0 && !watching ? null : (view.counts[seat] ?? 0)}
            active={active} clock={view.turn === seat ? clockFrac : null} bubble={bubble}
            side={rel === 2 ? 'below' : rel === 1 ? 'left' : 'right'} onPress={() => onSeat(seat)} />
        );
        return (
          <Fragment key={`p${rel}`}>
            {L.turn ? null : <NameBar seat={seats[seat]} rel={rel} rect={L.names[rel]} score={scores[seat] ?? 0} active={active} clock={active ? clockFrac : null}
              opened={view.opened[seat] === true} with={state.openings[seat] ?? null} tint={tint} onPress={() => onSeat(seat)} />}
            {bubble ? <NameBubble rect={L.names[rel]} rel={rel} text={bubble} /> : null}
          </Fragment>
        );
      })}

      <Round rect={L.menu} icon="menu" label={t('okey.table.menu')} onPress={() => onMenu({ right: width - L.menu.x - L.menu.w, top: L.menu.y + L.menu.h + 6 })} />
      {L.chips ? !steady ? null : ruleTexts.map((x, i) => <RuleChip key={x.key} rect={(L.chips as Rect[])[i] as Rect} text={x.text} on={x.key === 'assist' && assisted} onPress={() => setScoreOpen(true)} />) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.scores')} onPress={() => setScoreOpen(true)} hitSlop={8} style={[abs(L.hand), styles.chip, styles.chipWide]}>
          <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.chipText}>
            {[t(view.config.team ? 'okey.badge.team' : 'okey.badge.single'), t('okey.badge.hand', { no: view.handNo, total: view.config.hands })].join(' · ')}
          </Text>
        </Pressable>
      )}
      {L.turn ? null : <Round rect={L.scores} icon="score" label={t('okey.table.scores')} onPress={() => setScoreOpen(true)} />}
      <Round rect={L.chat} icon="talk" dot={unread} label={t('okey.table.chat')} onPress={onChat} />

      {/* 101: my points and what opening asks for. Classic: which tile is the okey */}
      {is101 ? (watching ? null : (
        <PointsBalloon rect={L.sum} kind={opened ? 'held' : (open?.points ?? 0) >= view.limit.points ? 'ready' : 'collect'}
          text={opened ? String(view.hand.reduce((sum, id) => sum + leftoverPoints(id, view.okey), 0)) : view.limit.points > 101 ? `${open?.points ?? 0}/${view.limit.points}` : String(open?.points ?? 0)}
          label={`${t('okey.table.mine')} ${opened ? '' : t('okey.table.limitLine', { points: view.limit.points, pairs: view.limit.pairs })}`} />
      )) : (
        <View style={[abs(L.sum), styles.chip, styles.okeyIs]} pointerEvents="none">
          <View style={[styles.okeyDot, { backgroundColor: TILE_INK[view.okey.color] }]} />
          <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.chipText}>{t(`okey.table.okeyIs.${view.okey.color}` as 'okey.table.okeyIs.0', { value: view.okey.value })}</Text>
        </View>
      )}

      {/* what to do next; on tables with the helper a tap opens it */}
      {is101 ? (L.turn ? <TurnBar rect={L.hint} title={t('okey.table.yourTurn')} hint={hint} clock={clockFrac} onPress={helper ? onAssist : null} /> : null) : (
        <Pressable accessibilityRole={helper ? 'button' : 'text'} disabled={!helper} onPress={onAssist} style={[abs(L.hint), styles.hint]}>
          {mine ? <LinearGradient colors={[...a.go]} style={StyleSheet.absoluteFill} /> : null}
          <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.hintText, mine && styles.hintOn]}>{hint}</Text>
        </Pressable>
      )}

      {L.sort ? (is101 ? (
        <>
          <TileKey rect={L.sort[0]} tiles="55" label={t('okey.assist.pairs')} onPress={() => session.assist('pairs')} />
          <TileKey rect={L.sort[1]} tiles="123" label={t('okey.assist.straight')} onPress={() => session.assist('straight')} />
        </>
      ) : (
        <>
          <Key rect={L.sort[0]} icon="copy-outline" label={t('okey.assist.pairs')} onPress={() => session.assist('pairs')} />
          <Key rect={L.sort[1]} icon="albums-outline" label={t('okey.assist.straight')} onPress={() => session.assist('straight')} />
        </>
      )) : null}
      {watching ? null : is101 ? (L.turn ? (
        <>
          <TileKey rect={L.actions[0] as Rect} tiles="123" label={t('okey.action.openSeries')} off={!acting || byPairs} go={assisted && acting && !byPairs && (open?.points ?? 0) > 0 && (opened || (open?.points ?? 0) >= view.limit.points)} onPress={attemptSeries} />
          <TileKey rect={L.actions[1] as Rect} tiles="55" label={t('okey.action.openPairsBtn')} off={!acting || (opened && !byPairs && !tablePairs)} go={assisted && acting && (open?.pairs.length ?? 0) >= (opened ? 1 : view.limit.pairs) && (!opened || byPairs || tablePairs)} onPress={attemptPairs} />
          <TileKey rect={L.actions[2] as Rect} label={t(takenInHand && !view.laid ? 'okey.action.putBack' : 'okey.action.takeBack')} off={!acting || !(view.laid || takenInHand)} onPress={attemptTakeBack} />
          <TileKey rect={L.actions[3] as Rect} label={t('okey.action.addTiles')} off={!acting || !opened || view.hand.length <= 1} go={fitting > 0} onPress={attemptAdd} />
        </>
      ) : null) : (
        <>
          <Key rect={L.actions[0] as Rect} icon="flag-outline" label={t('okey.action.finish')} off={!acting || selected === null} onPress={() => { if (selected !== null) { session.move({ t: 'finish', tile: selected }); setSelected(null); } }} />
          {assisted ? <Key rect={L.actions[1] as Rect} icon="bulb-outline" label={t('okey.assist.more')} onPress={onAssist} /> : null}
        </>
      )}

      {/* the rack last: a tile under the finger goes over everything but what is opened over the table */}
      {/* `zIndex`: the order of the tiles stays inside the rack; without it iOS lays them over the score card */}
      <View collapsable={false} style={[abs(L.rack), { zIndex: carried ? 1 : 0 }]}>
        <RackView rack={rack} okey={view.okey} metrics={L.metrics} selected={selected} islek={islek} moving={effects} onSelect={setSelected} onRack={session.setRack} over={overTable} onCarry={onCarry} />
      </View>
      {ready.map((g) => <ReadyLine key={g.slot} {...readyEnds(L, g.slot, g.len)} />)}
      {effects && ready.length > 0 ? <Flames tops={ready.map((g) => { const { from, to } = readyEnds(L, g.slot, g.len); return { x: from.x, y: from.y, w: to.x + to.w - from.x, tiles: g.len }; })} /> : null}
      {mayAdd && L.grid && steady ? <MeldTargets melds={view.melds} grid={L.grid} aims={aims} any={canAdd} held={carried && assisted ? { tile: carried.tile, okey: view.okey, over: carried.over } : null} onAdd={onPlace} /> : null}
      {throwZone ? <ZonePill rect={throwZone} text={t('okey.table.zoneThrow')} tint={SIGN.drop} /> : null}
      {backZone ? <ZonePill rect={backZone} text={t('okey.action.putBack')} tint={SIGN.back} /> : null}
      {drawing ? <DrawTile key={`pile${view.pileCount}`} rect={L.pile} size={L.metrics} tile={null} okey={view.okey} label={t('okey.table.pile', { count: view.pileCount })} onTap={() => draw('pile')} land={(p) => drawTo('pile', p)} /> : null}
      {drawing && ground !== null ? <DrawTile key={`ground${ground}`} rect={L.discard[3]} size={L.metrics} tile={ground} okey={view.okey} label={t('okey.table.ground')} onTap={() => draw('discard')} land={(p) => drawTo('discard', p)} onLift={setLifted} /> : null}

      {opening ? <Opening key={opening.id} flights={opening.plan.flights} melds={opening.plan.melds} okey={view.okey} box={{ w: L.metrics.tileW, h: L.metrics.tileH }} /> : null}
      {fire ? <Fire key={fire.id} rect={L.discard[fire.rel]} points={`+${fire.points}`} left={fire.rel === 2 || fire.rel === 3} /> : null}
      {shouted !== null && L.grid ? <Shout rect={{ x: L.grid.laneX[0], y: L.grid.y, w: L.chat.x - L.grid.laneX[0], h: L.rack.y - L.grid.y }} title={t('okey.fx.opened')} points={shouted} /> : null}
      {effects ? <Trail ref={trail} /> : null}

      {!state.connected ? <View pointerEvents="none" style={[styles.offline, { left: L.menu.x + L.menu.w - 12, top: L.menu.y + L.menu.h - 12 }]}><Icon name="cloud-offline-outline" size={13} color={SIGN.hurry} /></View> : null}

      <ScoreBoard visible={scoreOpen} onClose={() => setScoreOpen(false)} state={state} />
      {banner ? (
        <View pointerEvents="none" style={styles.bannerWrap}><View style={styles.banner}><Text variant="caption" style={styles.bannerText}>{banner.text}</Text></View></View>
      ) : null}
      <Sheet visible={confirm !== null} title={confirm?.title ?? ''} onClose={() => setConfirm(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="body">{confirm?.body ?? ''}</Text>
          <Button label={confirm?.go ?? ''} onPress={() => { const run = confirm?.run; setConfirm(null); run?.(); }} />
          <Button label={t('okey.confirm.stay')} variant="ghost" onPress={() => setConfirm(null)} />
        </View>
      </Sheet>
    </View>
  );
}

/** What a seat has thrown: the newest tile, in classic with the two before it peeping out from under it. */
function Discards({ pile, rel, rect, fan, okey }: { pile: readonly TileId[]; rel: Rel; rect: Rect; fan: number; okey: TableState['view']['okey'] }) {
  const styles = useThemed(createStyles);
  const shown = pile.slice(-fan);
  const out = rel === 2 || rel === 3 ? -1 : 1;
  if (shown.length === 0) return rel === 0 ? null : <View pointerEvents="none" style={[abs(rect), styles.empty]} />;
  return (
    <View style={abs(rect)} pointerEvents="none">
      {shown.map((id, i) => {
        const k = shown.length - 1 - i;
        const tile = <OkeyTile id={id} okey={okey} box={rect} />;
        return <View key={id} style={{ position: 'absolute', transform: [{ translateX: out * k * rect.w * 0.22 }, { translateY: k * 1.5 }, { rotate: `${out * k * 4}deg` }] }}>{k === 0 ? <Pop tileKey={id}>{tile}</Pop> : tile}</View>;
      })}
    </View>
  );
}

/** The place on my right where I throw, bright while I may. Classic says so in words over it; in 101 the bar at the top does, and an arrow stands in the empty place. */
function DropPlace({ rect, on, chosen, empty, label, action, onPress }: { rect: Rect; on: boolean; chosen: boolean; empty: boolean; label: string | null; action: string; onPress: () => void }) {
  const styles = useThemed(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={action} accessibilityState={{ disabled: !chosen }} disabled={!chosen} onPress={onPress} hitSlop={6} style={[abs(rect), styles.drop, on ? styles.dropOn : null, empty && on && styles.dropFill]}>
      {chosen ? <Blink radius={10} /> : null}
      {on && label ? <View style={styles.dropPill} pointerEvents="none"><Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={styles.dropText}>{label}</Text></View> : null}
      {on && !label && empty ? <Icon name="arrow-down" size={18} color={SIGN.drop} /> : null}
    </Pressable>
  );
}

/** One of the two wide places at the sides of the table while a tile is in the hand, and its name over everything. */
function ZonePlace({ rect, over, tint: [edge, fill, lit] }: { rect: Rect; over: boolean; tint: readonly [string, string, string] }) {
  return <View pointerEvents="none" style={[abs(rect), { borderRadius: 11, borderWidth: 2, borderStyle: over ? 'solid' : 'dashed', borderColor: edge, backgroundColor: over ? lit : fill }]} />;
}
function ZonePill({ rect, text, tint }: { rect: Rect; text: string; tint: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: rect.x - 20, width: rect.w + 40, top: rect.y + rect.h / 2 - 12, alignItems: 'center' }}>
      <View style={{ borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: tint }}><Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={{ color: SIGN.onSign, fontSize: 11.5, lineHeight: 15, fontWeight: '800' }}>{text}</Text></View>
    </View>
  );
}

function Label({ rect, text }: { rect: Rect; text: string }) {
  const styles = useThemed(createStyles);
  return <View pointerEvents="none" style={abs(rect)}><Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.label}>{text}</Text></View>;
}

function Round({ rect, icon, label, dot = false, onPress }: { rect: Rect; icon: OkeyIconName; label: string; dot?: boolean; onPress: () => void }) {
  const styles = useThemed(createStyles);
  const a = useOkeyTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[abs(rect), styles.round, { borderRadius: Math.min(rect.w / 2, rect.h * 0.42) }]}>
      <LinearGradient colors={[...a.button]} style={[StyleSheet.absoluteFill, { borderRadius: Math.min(rect.w / 2, rect.h * 0.42) }]} />
      <OkeyIcon name={icon} size={Math.round(Math.min(rect.w * 0.62, rect.h * 0.82))} />
      {dot ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

/** A button beside the rack: dimmed while it cannot be used, bright when it is the thing to do (only on tables with the helper). */
function Key({ rect, icon, label, off, go, onPress }: { rect: Rect; icon: IconName; label: string; off?: boolean; go?: boolean; onPress: () => void }) {
  const styles = useThemed(createStyles);
  const a = useOkeyTheme();
  const gold = go === true && off !== true;
  const ink = gold ? a.goText : a.text;
  // a long word is written smaller, never broken in two
  const words = label.split(' ');
  const longest = Math.max(...words.map((w) => w.length));
  const size = Math.max(8, Math.min(12.5, rect.w * 0.163, (rect.w - 6) / (longest * 0.74)));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off === true }} disabled={off} onPress={onPress} style={[abs(rect), styles.key, gold && styles.keyGold, off && styles.keyOff]}>
      <LinearGradient colors={gold ? [...a.go] : [...a.button]} style={StyleSheet.absoluteFill} />
      <View><Icon name={icon} size={Math.round(Math.min(20, rect.h * 0.32))} color={gold ? a.goText : a.accent} /></View>
      <Text variant="caption" numberOfLines={Math.min(2, words.length)} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.keyText, { color: ink, fontSize: size, lineHeight: Math.round(size * 1.22) }]}>{label}</Text>
    </Pressable>
  );
}

/** The green line under a finished set or run on the rack (tables with the helper). */
function ReadyLine({ from, to }: { from: Rect; to: Rect }) {
  const styles = useThemed(createStyles);
  return <View pointerEvents="none" style={[styles.ready, { left: from.x + 3, width: to.x + to.w - from.x - 6, top: from.y + from.h }]} />;
}
function readyEnds(L: TableLayout, slot: number, len: number): { from: Rect; to: Rect } {
  const place = (i: number): Rect => { const p = slotSpot(L.metrics, i); return { x: L.rack.x + p.x, y: L.rack.y + p.y, w: L.metrics.tileW, h: L.metrics.tileH + 3 }; };
  return { from: place(slot), to: place(slot + len - 1) };
}

/** What somebody has just written in the room's chat, beside their picture. */
function tableBubbles(state: TableState, seat: Seat, now: number): string | null {
  const nowMs = Math.max(now, Date.now());
  return state.said.findLast((x) => x.seat === seat && nowMs - x.at < 6000)?.text ?? null;
}

const createStyles = (a: OkeyTheme) => StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  waits: { opacity: 0 },
  /** `userSelect`: on the web a drag over the cloth must not mark the numbers. */
  table: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 0, userSelect: 'none' },
  empty: { borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(0,0,0,0.16)' },
  frame: { position: 'absolute', left: -7, right: -7, top: -7, bottom: -8, borderRadius: 12, padding: 3 },
  frameIn: { flex: 1, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.5)' },
  pileCount: { minWidth: 26, height: 21, paddingHorizontal: 6, borderRadius: 11, backgroundColor: a.plate, alignItems: 'center', justifyContent: 'center' },
  pileCountLow: { position: 'absolute', bottom: -4, height: 16, paddingHorizontal: 5 },
  pileText: { color: a.text, fontSize: 12, lineHeight: 16, fontWeight: '800' },
  label: { color: a.label, fontSize: 9.5, lineHeight: 12.5, textAlign: 'center' },
  dot: { position: 'absolute', right: -3, top: -3, width: 10, height: 10, borderRadius: 5, backgroundColor: SIGN.hurry, borderWidth: 1.5, borderColor: a.text },
  round: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: a.plateEdge },
  chip: { alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: a.plate, borderWidth: 1, borderColor: a.plateEdge, paddingHorizontal: 3 },
  chipWide: { paddingHorizontal: 10 },
  chipText: { color: a.accent, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  okeyIs: { flexDirection: 'row', gap: 6, paddingHorizontal: 10 },
  okeyDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)' },
  hint: { borderRadius: 13, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: a.plate, borderWidth: 1, borderColor: a.plateEdge },
  hintText: { color: a.text, fontSize: 10.5, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
  hintOn: { color: a.goText, fontWeight: '700' },
  drop: { borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  dropOn: { borderWidth: 2, borderColor: SIGN.drop },
  dropFill: { backgroundColor: SIGN.dropFill },
  dropText: { color: a.goText, fontSize: 9.5, lineHeight: 13, fontWeight: '700', textAlign: 'center' },
  dropPill: { position: 'absolute', top: -19, left: -14, right: -14, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: a.go[0] },
  key: { borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 3, borderWidth: 1, borderColor: a.plateEdge },
  keyGold: { borderColor: a.goEdge },
  keyOff: { opacity: 0.55 },
  keyText: { fontWeight: '700', textAlign: 'center' },
  ready: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: SIGN.ready },
  offline: { position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: a.cloth[2], alignItems: 'center', justifyContent: 'center' },
  bannerWrap: { position: 'absolute', left: 0, right: 0, top: 64, alignItems: 'center' },
  banner: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14, backgroundColor: SIGN.bubble, maxWidth: 460 },
  bannerText: { color: SIGN.bubbleText, fontWeight: '700', textAlign: 'center' },
});
