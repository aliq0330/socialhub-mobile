import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { Button, Icon, Sheet, Text } from '@/shared/components';

import { groundTile } from '../engine/view.ts';
import type { OkeySession, SessionState } from '../client/session.ts';
import { addPlans, groupsOfRack, islekTiles, openableGroups, planAutoAdd } from '../client/rackModel.ts';
import { relOf, tableLayout } from '../client/tableLayout.ts';
import { turnColor } from '../client/turnColor.ts';
import type { Rect, Rel } from '../client/tableLayout.ts';
import type { Rack } from '../engine/assist.ts';
import { rackOf } from '../engine/assist.ts';
import type { TileId } from '../engine/tiles.ts';
import { leftoverPoints } from '../engine/tiles.ts';
import type { Seat } from '../engine/types.ts';
import { TURN_MS } from '../engine/types.ts';
import { MELD_OWNER, TABLE_ART, TILE } from './art.ts';
import { Blink } from './Blink.tsx';
import { MeldsView } from './MeldsView.tsx';
import { OkeyTile, TileBack } from './OkeyTile.tsx';
import { useOkeySkin } from './skin.ts';
import { RackView } from './RackView.tsx';
import { SeatPlate } from './SeatPlate.tsx';
import { ScoreBoard } from './ScoreBoard.tsx';
import { Rack3DTouch } from './Rack3DTouch.tsx';
import { Table3D } from './Table3D.tsx';
import { useTableView } from '../client/tableViewPref.ts';
import { INTRO_FADE_MS } from '../render3d/intro.ts';
import type { FocusRel, SceneFrame, SceneHits, SceneModel } from '../render3d/scene.ts';
import { useNow } from './useNow.ts';

type T = ReturnType<typeof useT>;

interface Props {
  session: OkeySession;
  state: SessionState;
  onMenu: () => void;
  onChat: () => void;
  onAssist: () => void;
  onSeat: (seat: Seat) => void;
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

interface Confirm { title: string; body: string; go: string; run: () => void }

/** The landscape Okey table: felt in two halves, four seats with the corner ground slots, indicator and draw pile, melds and the pairs strip, the rack with its buttons, and (101, my turn) the action column and the turn clock. */
export function TableView({ session, state, onMenu, onChat, onAssist, onSeat }: Props) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const skin = useOkeySkin();
  const view = state.view;
  const room = state.room;
  const [selected, setSelected] = useState<TileId | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  // the action column (101, my turn) is the only thing that needs the room right of the pairs strip: on other turns the felt takes it
  const actionCol = view !== null && view.config.mode === 'e101' && view.turn === view.seat && view.status === 'playing';
  const L = useMemo(() => tableLayout(width, height, insets, actionCol), [width, height, insets, actionCol]);
  const clockOn = state.turnEndsAt > 0;
  const now = useNow(true, clockOn ? 250 : 1000);

  const rack: Rack | null = useMemo(() => (view ? (state.rack && state.rack.length === 30 ? state.rack : rackOf(view.hand, null)) : null), [view, state.rack]);

  // 3D table (default) or the flat one; a phone that cannot draw it falls back to 2D for this table
  const mode = useTableView((s) => s.mode);
  // the 2D -> 3D switch animation (render3d/intro.ts): the flat table stays on top of the 3D picture until that is drawn, then fades out
  const intro = useTableView((s) => s.intro);
  const [flatGoneFor, setFlatGoneFor] = useState(0);
  const [flatFade, setFlatFade] = useState<{ intro: number; value: Animated.Value } | null>(null);
  const [failed3d, setFailed3d] = useState(false);
  const use3d = mode === '3d' && !failed3d;
  const [hits, setHits] = useState<SceneHits | null>(null);
  // a close look at another player's melds (3D): tapping their meld area moves the camera there, "back" or a tap returns
  const [focus, setFocus] = useState<FocusRel | null>(null);
  const [dragging, setDragging] = useState<TileId | null>(null);
  const frame: SceneFrame = useMemo(() => ({ width, height, bandTop: L.felt.y, bandBottom: L.plate[0].y, rack: L.rack }), [width, height, L]);
  const model: SceneModel | null = useMemo(() => {
    if (!view || !rack) return null;
    const acting3d = view.turn === view.seat && view.status === 'playing' && view.phase === 'act';
    const canAdd3d = acting3d && selected !== null && view.opened[view.seat] === true && view.openedByPairs[view.seat] !== true && view.config.mode === 'e101';
    return {
      view, rack, selected, hidden: dragging,
      islek: acting3d ? islekTiles(view) : undefined,
      aims: canAdd3d && view.config.assisted && selected !== null ? addPlans(view, selected) : [],
    };
  }, [view, rack, selected, dragging]);
  const fail3d = useMemo(() => () => {
    useTableView.getState().endIntro();
    setFailed3d(true);
    setBanner(t('okey.table3d.failed'));
    setTimeout(() => setBanner(null), 4000);
  }, [t]);

  // A tile that left the hand (thrown, laid down) cannot stay selected.
  useEffect(() => { if (selected !== null && view && !view.hand.includes(selected)) setSelected(null); }, [view, selected]);

  // A short banner for penalties and a tile put back (everyone at the table sees what happened).
  useEffect(() => {
    if (!room) return undefined;
    let text: string | null = null;
    for (const e of state.events) {
      if (e.e === 'penalty') text = t(`okey.toast.penalty.${e.reason}` as 'okey.toast.penalty.wrong_open', { name: room.seats[e.seat]?.name ?? '' });
      else if (e.e === 'takeBack' && e.ground && e.seat === view?.seat) text = t('okey.toast.groundBack');
    }
    if (!text) return undefined;
    setBanner(text);
    const h = setTimeout(() => setBanner(null), 3200);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.eventSeq]);

  if (!view || !room || !rack) return null;
  const me = view.seat;
  const mine = view.turn === me && view.status === 'playing';
  const drawing = mine && view.phase === 'draw';
  const acting = mine && view.phase === 'act';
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
  const draw = (from: 'pile' | 'discard') => {
    if (!drawing) return;
    if (from === 'discard' && ground === null) return;
    session.move({ t: 'draw', from });
  };
  const throwTile = (id: TileId) => {
    if (!acting) return;
    setSelected(null);
    session.move({ t: 'discard', tile: id });
  };
  const say = (text: string) => { setBanner(text); };
  const startIntro = () => {
    setHits(null);
    const value = new Animated.Value(1);
    setFlatFade({ intro, value });
    Animated.timing(value, { toValue: 0, duration: INTRO_FADE_MS, useNativeDriver: true }).start(() => setFlatGoneFor(intro));
  };
  const showFlatFade = use3d && intro !== 0 && flatGoneFor !== intro;
  // touch targets are measured again once the camera has moved (the old ones point at the other view)
  const look = (rel: FocusRel | null) => { setHits(null); setFocus(rel); };
  // the close look ends by itself when the table is not 3D, the switch animation plays, or that player has no melds any more (new hand)
  const focused = focus !== null && use3d && !showFlatFade && intro === 0 && view.melds.some((m) => m.owner === seatOf(focus)) ? focus : null;
  const badges = tableBadges(view.config, t, view.handNo);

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
    if (takenInHand) session.move({ t: 'takeBack' });
  };
  const attemptAdd = () => {
    if (!acting || !opened || byPairs) return;
    const plan = planAutoAdd(view);
    if (plan.length === 0) { say(t('okey.toast.nothingToAdd')); return; }
    for (const a of plan) session.move(a);
    setSelected(null);
  };

  const showActions = is101 && mine;
  const islek = acting ? islekTiles(view) : undefined;
  const canAdd = acting && selected !== null && opened && !byPairs && is101;
  // where the selected tile fits (assisted tables only): the empty cell at the end of each meld it can join
  const aims = canAdd && view.config.assisted && selected !== null ? addPlans(view, selected) : [];
  const pillValue = !is101 ? null : opened ? view.hand.reduce((sum, id) => sum + leftoverPoints(id, view.okey), 0) : (open?.points ?? 0);
  const hint = view.status !== 'playing' ? t('okey.table.handOver')
    : drawing ? t('okey.table.hintDraw')
    : acting ? (takenInHand && is101 ? t('okey.table.hintUseTaken') : is101 && !opened ? t('okey.table.hintOpen') : t('okey.table.hintThrow'))
    : t('okey.table.waiting', { name: room.seats[view.turn]?.name ?? '' });

  // the flat (2D) table: shown in 2D mode, and once more, untouchable, while it fades out over the 3D picture after a switch
  const flatBoard = () => (<>
      {/* corner slots: the ground piles lie outside the felt, in front of the player who may take the top tile */}
      {([0, 1, 2, 3] as Rel[]).map((rel) => {
        const seat = seatOf(rel);
        const pile = view.discards[seat] ?? [];
        const top = pile.length ? (pile[pile.length - 1] as TileId) : null;
        const takeable = rel === 3 && drawing && top !== null;
        return (
          <Pressable key={`d${rel}`} accessibilityRole="button" accessibilityLabel={t('okey.table.ground')} disabled={!takeable} onPress={() => draw('discard')} style={[abs(L.discard[rel]), styles.slot, top === null && styles.slotEmpty]}>
            {top !== null ? (
              <Pop tileKey={top}><OkeyTile id={top} okey={view.okey} box={L.small} /></Pop>
            ) : null}
            {takeable ? <Blink /> : null}
            {pile.length > 1 ? <View style={styles.count}><Text variant="caption" style={styles.countText}>{pile.length}</Text></View> : null}
          </Pressable>
        );
      })}

      {/* the felt: two halves with a line between them */}
      <View style={[abs(L.felt), styles.felt, { backgroundColor: skin.cloth.b }]}>
        <View style={styles.gridV} />
      </View>
      {/* the strip of pairs laid by pair openers: three lanes of 13 rows */}
      <View style={[abs(L.pairs), styles.felt, { backgroundColor: skin.cloth.b }]}>
        <MeldsView mode="pairs" melds={view.melds} okey={view.okey} layout={L} onAdd={() => undefined} />
      </View>
      {/* sets and runs: both halves are a 13 x 13 grid, column k = tile number k */}
      <View style={abs(L.felt)} pointerEvents="box-none">
        <View style={{ position: 'absolute', left: 3, top: 3, width: L.felt.w - 6, height: L.felt.h - 6 }} pointerEvents="box-none">
          <MeldsView melds={view.melds} okey={view.okey} layout={L} aims={aims} canAdd={canAdd}
            onAdd={(id) => { if (selected !== null) { session.move({ t: 'add', tile: selected, meld: id }); setSelected(null); } }} />
        </View>
      </View>

  </>);
  const flatInfo = () => (<>
      <View style={abs(L.indicator)} pointerEvents="none">
        <OkeyTile id={view.indicator} okey={view.okey} box={L.infoTile} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.pile', { count: view.pileCount })} disabled={!drawing} onPress={() => draw('pile')} style={[abs(L.pile), styles.slot]}>
        <TileBack box={L.infoTile} />
        {drawing ? <Blink /> : null}
        <View style={styles.pileCount}><Text variant="caption" style={styles.countText}>{view.pileCount}</Text></View>
      </Pressable>
  </>);
  const flatRack = () => (
      <View style={abs(L.rack)}>
        <RackView
          rack={rack}
          okey={view.okey}
          metrics={L.metrics}
          selected={selected}
          islek={islek}
          canThrow={acting}
          onSelect={setSelected}
          onRack={(next) => session.setRack(next)}
          onThrow={throwTile}
          onBlocked={() => undefined}
        />
      </View>
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[TABLE_ART.bgA, TABLE_ART.bgB]} style={StyleSheet.absoluteFill} />
      {use3d && model ? (
        <Table3D model={model} frame={frame} onHits={setHits} onFailed={fail3d}
          intro={intro !== 0} onIntroStart={startIntro} onIntroEnd={() => useTableView.getState().endIntro()} focus={focused} />
      ) : null}
      {showFlatFade ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: flatFade?.intro === intro ? flatFade.value : 1 }]} pointerEvents="none">
          <LinearGradient colors={[TABLE_ART.bgA, TABLE_ART.bgB]} style={StyleSheet.absoluteFill} />
          {flatBoard()}
          {flatInfo()}
          {flatRack()}
        </Animated.View>
      ) : null}
      {use3d && hits && !showFlatFade && focused === null ? (
        <>
          {/* the other players' meld areas: a tap looks at them closely (not while a lifted tile can be added to melds) */}
          {canAdd ? null : hits.zones.map((z) => (
            <Pressable key={`z${z.rel}`} accessibilityRole="button" accessibilityLabel={t('okey.table3d.zoom', { name: room.seats[seatOf(z.rel)]?.name ?? '' })} onPress={() => look(z.rel)} style={abs(z.rect)} />
          ))}
          {/* touch targets over the 3D picture: the corner the left player threw to, the draw pile, the melds and the cells where the tile fits */}
          {([0, 1, 2, 3] as Rel[]).map((rel) => {
            const pile = view.discards[seatOf(rel)] ?? [];
            const takeable = rel === 3 && drawing && pile.length > 0;
            const lbl = hits.discardLabels[rel];
            return (
              <View key={`d3${rel}`} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                {takeable ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.ground')} onPress={() => draw('discard')} style={abs(hits.discards[rel])}><Blink /></Pressable>
                ) : null}
                {pile.length > 1 ? <View pointerEvents="none" style={[styles.badge3d, { left: lbl.x - 9, top: lbl.y - 9 }]}><Text variant="caption" style={styles.countText}>{pile.length}</Text></View> : null}
              </View>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.pile', { count: view.pileCount })} disabled={!drawing} onPress={() => draw('pile')} style={abs(hits.pile)}>
            {drawing ? <Blink /> : null}
          </Pressable>
          <View pointerEvents="none" style={[styles.pile3d, { left: hits.pileLabel.x - 11, top: hits.pileLabel.y - 24 }]}><Text variant="caption" style={styles.countText}>{view.pileCount}</Text></View>
          {canAdd ? hits.melds.map((m) => (
            <Pressable key={`m3${m.id}`} accessibilityRole="button" onPress={() => { if (selected !== null) { session.move({ t: 'add', tile: selected, meld: m.id }); setSelected(null); } }} style={abs(m.rect)} />
          )) : null}
          {hits.aims.map((a) => (
            <Pressable key={`a3${a.id}`} accessibilityRole="button" onPress={() => { if (selected !== null) { session.move({ t: 'add', tile: selected, meld: a.id }); setSelected(null); } }} style={abs(a.rect)}><Blink /></Pressable>
          ))}
        </>
      ) : null}

      {!use3d ? flatBoard() : null}

      {focused !== null ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table3d.back')} onPress={() => look(null)} style={[styles.focusArea, { top: L.felt.y, height: Math.max(40, L.rack.y - 30 - L.felt.y) }]} />
          <View style={[styles.focusBar, { top: L.felt.y + 6, left: L.felt.x, width: Math.max(160, L.badges.x - 8 - L.felt.x) }]} pointerEvents="box-none">
            <View style={styles.focusName} pointerEvents="none">
              <View style={[styles.focusDot, { backgroundColor: MELD_OWNER[seatOf(focused)] ?? MELD_OWNER[0] }]} />
              <Text variant="caption" numberOfLines={1} style={styles.chipText}>{t('okey.table3d.melds', { name: room.seats[seatOf(focused)]?.name ?? '' })}</Text>
            </View>
            <Chip label={t('okey.table3d.back')} primary onPress={() => look(null)} />
          </View>
        </>
      ) : null}

      {/* seats: all four plates when it is not my turn; on my turn none (the turn clock and the actions take their place) */}
      {([0, 1, 2, 3] as Rel[]).map((rel) => {
        if (mine) return null;
        const seat = seatOf(rel);
        const info = room.seats[seat];
        const c = tableBubbles(state, seat, now, t);
        return (
          <View key={`p${rel}`} style={abs(L.plate[rel])}>
            <SeatPlate
              seat={info}
              score={view.scores[seat] ?? 0}
              tiles={rel === 0 ? null : (view.counts[seat] ?? 0)}
              active={view.turn === seat && view.status === 'playing'}
              clock={view.turn === seat ? clockFrac : null}
              opened={view.opened[seat] === true}
              tint={MELD_OWNER[seat] ?? MELD_OWNER[0] as string}
              width={L.plate[rel].w}
              height={L.plate[rel].h}
              compact={rel === 1 || rel === 3}
              bubble={c}
              onPress={() => onSeat(seat)}
            />
          </View>
        );
      })}

      {/* info column: badges, indicator, draw pile with its count */}
      <View style={[abs(L.badges), styles.badges]} pointerEvents="none">
        {badges.map((b) => (<View key={b.key} style={[styles.badge, b.tone === 'on' && styles.badgeOn, b.tone === 'fold' && styles.badgeFold]}><Text variant="caption" style={styles.badgeText} numberOfLines={1}>{b.label}</Text></View>))}
      </View>
      {!use3d ? flatInfo() : null}

      {/* what to do next, left of the rack */}
      <View style={[abs(L.hint), styles.hint]} pointerEvents="none">
        {is101 && !opened && view.status === 'playing' ? <Text variant="caption" style={styles.limitText} numberOfLines={1}>{t('okey.table.limitLine', { points: view.limit.points, pairs: view.limit.pairs })}</Text> : null}
        <Text variant="caption" style={styles.hintText} numberOfLines={is101 && !opened && view.status === 'playing' ? 1 : 2}>{hint}</Text>
      </View>

      {/* top bar: my turn shows the green turn clock across it */}
      <View style={[abs(L.top), styles.top]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.menu')} onPress={onMenu} style={styles.topBtn}><Icon name="menu" size={20} color={TABLE_ART.text} /></Pressable>
        <View style={styles.topRight}>
          {state.local ? null : <Text variant="caption" style={styles.topCode}>{room.code}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.scores')} onPress={() => setScoreOpen(true)} style={styles.topBtn}><Icon name="podium-outline" size={20} color={TABLE_ART.text} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.chat')} onPress={onChat} style={styles.topBtn}><Icon name="chatbubble-ellipses-outline" size={20} color={TABLE_ART.text} /></Pressable>
          {state.link !== 'open' ? <View style={styles.topBtn}><Icon name="cloud-offline-outline" size={20} color={TABLE_ART.hurry} /></View> : null}
        </View>
      </View>
      {mine && clockFrac !== null ? (
        <View style={[abs(L.timer), styles.timer]} pointerEvents="none" accessibilityLabel={t('okey.table.clock')}>
          <Icon name="time-outline" size={16} color={TABLE_ART.text} />
          <View style={styles.timerTrack}>
            <View style={[styles.timerFill, { width: `${Math.round(clockFrac * 100)}%`, backgroundColor: turnColor(clockFrac) }]} />
          </View>
        </View>
      ) : null}

      {/* 101: the action column on my turn */}
      {showActions ? (
        <View style={[abs(L.actions), styles.actions101]} pointerEvents="box-none">
          <ActionButton label={t('okey.action.openSeries')} icon="albums-outline" enabled={acting && !byPairs} onPress={attemptSeries} />
          <ActionButton label={t('okey.action.openPairsBtn')} icon="copy-outline" enabled={acting && (!opened || byPairs || tablePairs)} onPress={attemptPairs} />
          <ActionButton label={t('okey.action.takeBack')} enabled={acting && (view.laid || takenInHand)} onPress={attemptTakeBack} />
          <ActionButton label={t('okey.action.addTiles')} enabled={acting && opened && !byPairs && view.hand.length > 1} onPress={attemptAdd} />
        </View>
      ) : null}

      {/* the number pill: arranged groups (blue, before opening) or tiles left (red, after opening) */}
      {pillValue !== null ? (
        <View style={[abs(L.pill), styles.pill, opened ? styles.pillRed : styles.pillBlue]} pointerEvents="none">
          <Text variant="caption" style={styles.pillText}>{pillValue}</Text>
        </View>
      ) : null}

      {/* rack, its side buttons and the actions */}
      {use3d ? (hits && !showFlatFade ? (
        <Rack3DTouch slots={hits.slots} rackBox={hits.rackBox} rack={rack} okey={view.okey} selected={selected} islek={islek} canThrow={acting}
          onSelect={setSelected} onRack={(next) => session.setRack(next)} onThrow={throwTile} onBlocked={() => undefined} onDrag={setDragging} />
      ) : null) : (
      flatRack()
      )}
      {view.config.assisted ? (
        <>
          <SideButton rect={L.ciftDiz} label={t('okey.assist.pairs')} onPress={() => session.assist('pairs')} />
          <SideButton rect={L.seriDiz} label={t('okey.assist.straight')} onPress={() => session.assist('straight')} />
        </>
      ) : null}
      <View style={[styles.actions, { left: L.rack.x, width: L.rack.w, top: L.rack.y - 28 }]} pointerEvents="box-none">
        {view.config.assisted ? <Chip label={t('okey.assist.more')} onPress={onAssist} /> : null}
        {acting && selected !== null ? <Chip label={t('okey.action.throw')} primary onPress={() => throwTile(selected)} /> : null}
        {acting && selected !== null && view.config.mode === 'classic' ? <Chip label={t('okey.action.finish')} primary onPress={() => { session.move({ t: 'finish', tile: selected }); setSelected(null); }} /> : null}
      </View>

      <ScoreBoard visible={scoreOpen} onClose={() => setScoreOpen(false)} state={state} />
      {banner ? (
        <View pointerEvents="none" style={styles.bannerWrap}><View style={styles.banner}><Text variant="caption" style={styles.bannerText}>{banner}</Text></View></View>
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

function ActionButton({ label, icon, enabled, onPress }: { label: string; icon?: 'albums-outline' | 'copy-outline'; enabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !enabled }} disabled={!enabled} onPress={onPress} style={[styles.act, enabled ? styles.actOn : styles.actOff]}>
      {icon ? <Icon name={icon} size={14} color={enabled ? '#2B1A05' : '#DCC49A'} /> : null}
      <Text variant="caption" numberOfLines={2} style={[styles.actText, !enabled && styles.actTextOff]}>{label}</Text>
    </Pressable>
  );
}

function SideButton({ rect, label, onPress }: { rect: Rect; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[abs(rect), styles.side]}>
      <Text variant="caption" style={styles.sideText} numberOfLines={3}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.chip, primary && styles.chipPrimary]}>
      <Text variant="caption" numberOfLines={1} style={[styles.chipText, primary && styles.chipTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

function emoteLabel(t: T, id: string): string {
  const labels: Record<string, string> = {
    clap: t('okey.emote.clap'), laugh: t('okey.emote.laugh'), wow: t('okey.emote.wow'), sad: t('okey.emote.sad'),
    angry: t('okey.emote.angry'), thumb: t('okey.emote.thumb'), fire: t('okey.emote.fire'), gg: t('okey.emote.gg'),
  };
  return labels[id] ?? id;
}

function tableBubbles(state: SessionState, seat: Seat, now: number, t: T): string | null {
  const nowMs = Math.max(now, Date.now());
  const e = [...state.emotes].reverse().find((x) => x.seat === seat && nowMs - x.at < 4000);
  const c = [...state.chat].reverse().find((x) => x.seat === seat && nowMs - x.at < 5000);
  if (e && (!c || e.at >= c.at)) return emoteLabel(t, e.emote);
  return c ? c.text : null;
}

function tableBadges(c: { mode: string; team: boolean; fold: boolean; assisted: boolean; hands: number }, t: T, handNo: number) {
  const out: { key: string; label: string; tone?: 'on' | 'fold' }[] = [
    { key: 'team', label: c.team ? t('okey.badge.team') : t('okey.badge.single') },
    { key: 'assist', label: c.assisted ? t('okey.badge.assisted') : t('okey.badge.plain'), tone: c.assisted ? 'on' : undefined },
  ];
  if (c.mode === 'e101') out.push({ key: 'fold', label: c.fold ? t('okey.badge.fold') : t('okey.badge.nofold'), tone: c.fold ? 'fold' : undefined });
  out.push({ key: 'hand', label: t('okey.badge.hand', { no: handNo, total: c.hands }) });
  return out;
}

const styles = StyleSheet.create({
  felt: { borderRadius: 10, backgroundColor: TABLE_ART.feltB, borderWidth: 3, borderColor: TABLE_ART.rim, overflow: 'hidden' },
  gridV: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, backgroundColor: 'rgba(214,190,140,0.35)' },
  slot: { alignItems: 'center', justifyContent: 'center' },
  slotEmpty: { borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.22)' },
  count: { position: 'absolute', right: -6, bottom: -6, minWidth: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: TABLE_ART.rim, alignItems: 'center' },
  countText: { color: TABLE_ART.text, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  label: { position: 'absolute', bottom: -18, left: -24, right: -24, textAlign: 'center', color: TABLE_ART.textDim, fontSize: 10 },
  backsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  backsCol: { alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' },
  badges: { gap: 2, alignItems: 'stretch' },
  badge: { paddingHorizontal: 2, paddingVertical: 1, borderRadius: 5, backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge, alignItems: 'center' },
  badgeOn: { backgroundColor: '#1F7A52' },
  badgeFold: { backgroundColor: '#A8342F' },
  badgeText: { color: TABLE_ART.text, fontSize: 9, lineHeight: 12, fontWeight: '700' },
  hint: { justifyContent: 'flex-end', gap: 1 },
  hintText: { color: TABLE_ART.text, textAlign: 'center', fontSize: 10, lineHeight: 13, backgroundColor: 'rgba(34,20,11,0.7)', paddingHorizontal: 6, borderRadius: 8, overflow: 'hidden' },
  limitText: { color: TABLE_ART.turn, textAlign: 'center', fontSize: 10, lineHeight: 13, fontWeight: '700', backgroundColor: 'rgba(34,20,11,0.7)', paddingHorizontal: 6, borderRadius: 8, overflow: 'hidden' },
  badge3d: { position: 'absolute', minWidth: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: TABLE_ART.rim, alignItems: 'center' },
  pile3d: { position: 'absolute', minWidth: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(34,20,11,0.75)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  pileCount: { position: 'absolute', alignSelf: 'center', top: '35%', minWidth: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(34,20,11,0.75)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 9, backgroundColor: 'rgba(34,20,11,0.7)', paddingHorizontal: 6 },
  timerTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  timerFill: { height: 6, borderRadius: 3 },
  actions101: { gap: 6, justifyContent: 'flex-start' },
  act: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 32, flexGrow: 1, flexShrink: 1, borderRadius: 8, paddingHorizontal: 4, borderWidth: 1 },
  actOn: { backgroundColor: '#F3F0E6', borderColor: '#FFFFFF' },
  actOff: { backgroundColor: 'rgba(74,47,24,0.7)', borderColor: 'rgba(255,255,255,0.18)' },
  actText: { color: '#2B1A05', fontWeight: '800', fontSize: 11, lineHeight: 13, textAlign: 'center', flexShrink: 1 },
  actTextOff: { color: '#DCC49A' },
  pill: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1.5 },
  pillBlue: { backgroundColor: '#1F4E8C', borderColor: '#7FB0F0' },
  pillRed: { backgroundColor: '#A8342F', borderColor: '#F09A96' },
  pillText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14, lineHeight: 18 },
  bannerWrap: { position: 'absolute', left: 0, right: 0, top: 64, alignItems: 'center' },
  banner: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14, backgroundColor: TABLE_ART.text, maxWidth: 460 },
  bannerText: { color: TABLE_ART.bg, fontWeight: '700', textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topCode: { color: TABLE_ART.textDim, fontWeight: '700', letterSpacing: 1 },
  topBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  side: { borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C98E3C', borderWidth: 2, borderColor: '#E7B766', padding: 2 },
  sideText: { color: '#2B1A05', fontWeight: '800', textAlign: 'center', fontSize: 12, lineHeight: 15 },
  actions: { position: 'absolute', flexDirection: 'row', justifyContent: 'flex-end', gap: 6, height: 26 },
  chip: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center', backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  focusArea: { position: 'absolute', left: 0, right: 0 },
  focusBar: { position: 'absolute', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  focusName: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: TABLE_ART.badge, borderWidth: 1, borderColor: TABLE_ART.plateEdge, flexShrink: 1 },
  focusDot: { width: 8, height: 8, borderRadius: 4 },
  chipPrimary: { backgroundColor: TILE.select, borderColor: TILE.select },
  chipText: { color: TABLE_ART.text, fontWeight: '700', fontSize: 12, lineHeight: 16 },
  chipTextPrimary: { color: '#2B1A05' },
});
