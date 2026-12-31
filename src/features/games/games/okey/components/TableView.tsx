import { LinearGradient } from 'expo-linear-gradient';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { Button, Icon, Sheet, Text, type IconName } from '@/shared/components';

import { groundTile, shownScores } from '../engine/view.ts';
import type { TableHand, TableState } from '../client/table.ts';
import { addPlans, allPlans, groupsOfRack, islekTiles, openableGroups, planAutoAdd, readyGroups, slotSpot, throwCosts } from '../client/rackModel.ts';
import { boardOf, dropTarget } from '../client/board.ts';
import { tableLayout } from '../client/tableLayout.ts';
import type { Rect, Rel, TableLayout } from '../client/tableLayout.ts';
import type { TileId } from '../engine/tiles.ts';
import { leftoverPoints } from '../engine/tiles.ts';
import type { Seat } from '../engine/types.ts';
import { TURN_MS } from '../engine/types.ts';
import { MELD_OWNER, RACK_ART, TABLE_ART, TILE_INK } from './art.ts';
import { Blink } from './Blink.tsx';
import { MeldTargets } from './MeldsView.tsx';
import { OkeyTile, TileBack } from './OkeyTile.tsx';
import { Person } from './Person.tsx';
import { GrowingCloth, NameBar, NameBubble, PointsBalloon, RuleChip, TileKey, TurnBar } from './PlusParts.tsx';
import { RackView } from './RackView.tsx';
import { ScoreBoard } from './ScoreBoard.tsx';
import { TableCloth } from './TableCloth.tsx';
import { useNow } from './useNow.ts';

interface Props {
  hand: TableHand;
  state: TableState;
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

/**
 * The landscape Okey table, laid out by `client/tableLayout.ts`. Classic never moves: when the
 * turn changes only light and colour change. In 101 the name bars make room on my turn for the clock, the four buttons and a larger cloth;
 * the rack, the piles and the thrown tiles stay where they are.
 */
export function TableView({ hand: session, state, onMenu, onChat, onAssist, onSeat }: Props) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { view, seats, rack } = state;
  const [selected, setSelected] = useState<TileId | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const { mode: rules, assisted } = view.config;
  const watching = state.watching;
  const clockOn = state.turnEndsAt > 0;
  const now = useNow(true, clockOn ? 250 : 1000);

  const mine = !watching && view.turn === view.seat && view.status === 'playing';
  const { left, right, top, bottom } = insets;
  const L = useMemo(() => tableLayout(width, height, { left, right, top, bottom }, { mode: rules, assisted, watching, turn: mine }), [width, height, left, right, top, bottom, rules, assisted, watching, mine]);
  // A tile that left the hand (thrown, laid down) cannot stay selected.
  useEffect(() => { if (selected !== null && !view.hand.includes(selected)) setSelected(null); }, [view, selected]);

  // A short banner for penalties and a tile put back (everyone at the table sees what happened).
  useEffect(() => {
    let text: string | null = null;
    for (const e of state.events) {
      if (e.e === 'penalty') text = t(`okey.toast.penalty.${e.reason}` as 'okey.toast.penalty.fed', { name: seats[e.seat]?.name ?? '', points: e.points });
      else if (e.e === 'okeyTaken') text = t('okey.toast.okeyTaken', { name: seats[e.seat]?.name ?? '' });
      else if (e.e === 'record') text = t('okey.toast.record', { name: seats[e.seat]?.name ?? '' });
      else if (e.e === 'takeBack' && e.ground && e.seat === view.seat) text = t('okey.toast.groundBack');
    }
    if (!text) return undefined;
    setBanner(text);
    const h = setTimeout(() => setBanner(null), 3200);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.eventSeq]);

  // the tile I took from the ground must be used: said once in full, the short words stay beside the cloth
  const took = view.config.mode === 'e101' && !watching && view.turn === view.seat && view.fromGround !== null && view.hand.includes(view.fromGround);
  useEffect(() => {
    if (!took) return undefined;
    setBanner(t('okey.table.hintUseTaken'));
    const h = setTimeout(() => setBanner(null), 4200);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [took]);

  const me = view.seat;
  const scores = shownScores(view);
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
  // a table with the helper says so before a throw that costs 101 (not while the tile from the ground still has to be used: that is refused anyway)
  const warned = (id: TileId) => (assisted && !takenInHand ? throwCosts(view, id) : null);
  const throwTile = (id: TileId) => {
    if (!acting) return;
    setSelected(null);
    const run = () => session.move({ t: 'discard', tile: id });
    const cost = warned(id);
    if (cost) setConfirm({ title: t(cost === 'okey' ? 'okey.confirm.okeyTitle' : 'okey.confirm.islekTitle'), body: t(cost === 'okey' ? 'okey.confirm.okeyBody' : 'okey.confirm.islekBody'), go: t('okey.confirm.throwGo'), run });
    else run();
  };
  const say = (text: string) => { setBanner(text); setTimeout(() => setBanner((b) => (b === text ? null : b)), 3200); };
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
  const [carried, setCarried] = useState<{ tile: TileId; over: number | null } | null>(null);
  const mayAdd = acting && opened && is101;
  const inHand = carried?.tile ?? selected;
  const aims = useMemo(() => (!mayAdd || !view.config.assisted ? [] : inHand === null ? allPlans(view) : addPlans(view, inHand)), [mayAdd, view, inHand]);
  const addTo = (meld: number, tile: TileId | null = selected) => { if (tile !== null) { session.move({ t: 'add', tile, meld }); setSelected(null); } };
  const onPlace = (meld: number, tile?: TileId) => { if (selected === null) setSelected(tile ?? null); else addTo(meld); };
  const plansOf = (tile: TileId) => boardOf(view.melds, L.grid as NonNullable<typeof L.grid>, addPlans(view, tile));
  /** The place on the cloth under a carried tile, for whoever may add. `p` from the rack's corner. */
  const target = (tile: TileId, p: { x: number; y: number }) => (mayAdd && L.grid ? dropTarget(plansOf(tile), { x: L.rack.x + p.x, y: L.rack.y + p.y }) : null);
  const onCarry = (tile: TileId, p: { x: number; y: number } | null) => {
    const to = p && assisted ? target(tile, p) : null;
    const over = to?.fits ? to.id : null;
    setCarried((was) => (p === null ? null : was?.tile === tile && was.over === over ? was : { tile, over }));
  };
  const overTable = (tile: TileId, p: { x: number; y: number }) => {
    const to = target(tile, p);
    // on a group: it is laid there. A tile that fits nowhere is simply thrown; the helper does not let a wrong try happen by accident.
    const nowhere = addPlans(view, tile).length === 0;
    // a wrong try on a table without the helper is judged as one, and the tile goes home at once
    if (to && !nowhere && !to.fits && !assisted) { addTo(to.id, tile); return 'home' as const; }
    if (to?.fits) return { middle: { x: to.rect.x + to.rect.w / 2 - L.rack.x, y: to.rect.y + to.rect.h / 2 - L.rack.y }, put: () => addTo(to.id, tile) };
    if (to && !nowhere) { say(t('okey.err.cannot_add')); return 'home' as const; }
    if (warned(tile)) { throwTile(tile); return 'home' as const; }
    return null;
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
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: TABLE_ART.bgB }]} />
      <TableCloth layout={L} />
      {L.grid ? <GrowingCloth melds={view.melds} grid={L.grid} aims={aims} /> : null}
      {([0, 1, 2, 3] as Rel[]).map((rel) => <Discards key={rel} pile={view.discards[seatOf(rel)] ?? []} rel={rel} rect={L.discard[rel]} fan={is101 ? 1 : 3} okey={view.okey} />)}
      <View style={abs(L.indicator)} pointerEvents="none">
        {is101 ? null : <LinearGradient colors={[...RACK_ART.cap]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.frame}><View style={styles.frameIn} /></LinearGradient>}
        <OkeyTile id={view.indicator} okey={view.okey} box={L.indicator} />
      </View>
      <View style={abs(L.pile)} pointerEvents="none">
        {Array.from({ length: Math.min(4, Math.ceil(view.pileCount / 5)) }, (_, i, all = Math.min(4, Math.ceil(view.pileCount / 5))) => (
          <View key={i} style={{ position: 'absolute', left: (all - 1 - i) * 1.5, top: (all - 1 - i) * 2.5 }}><TileBack box={L.pile} /></View>
        ))}
      </View>

      {/* words under the tiles beside the cloth */}
      {L.indicatorLabel ? <Label rect={L.indicatorLabel} text={t('okey.table.indicator')} /> : null}
      {L.pileLabel ? <Label rect={L.pileLabel} text={t('okey.table.deck')} /> : null}

      {/* the pile and the tile I may take */}
      <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.pile', { count: view.pileCount })} disabled={!drawing} onPress={() => draw('pile')} hitSlop={4} style={[abs(L.pile), styles.centre]}>
        {drawing ? <Blink /> : null}
        <View style={[styles.pileCount, is101 && styles.pileCountLow]}><Text variant="caption" maxFontSizeMultiplier={1} style={styles.pileText}>{view.pileCount}</Text></View>
      </Pressable>
      {drawing && ground !== null ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.ground')} onPress={() => draw('discard')} hitSlop={6} style={abs(L.discard[3])}><Blink /></Pressable>
      ) : null}

      {/* where I throw: drag a tile up, or choose one and tap here */}
      {watching ? null : <DropPlace rect={L.drop} on={acting} chosen={acting && selected !== null} empty={(view.discards[me]?.length ?? 0) === 0} label={is101 ? null : t('okey.table.throwHere')}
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

      <Round rect={L.menu} icon="menu" label={t('okey.table.menu')} onPress={onMenu} />
      {L.chips ? ruleTexts.map((x, i) => <RuleChip key={x.key} rect={(L.chips as Rect[])[i] as Rect} text={x.text} on={x.key === 'assist' && assisted} onPress={() => setScoreOpen(true)} />) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('okey.table.scores')} onPress={() => setScoreOpen(true)} hitSlop={8} style={[abs(L.hand), styles.chip, styles.chipWide]}>
          <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.chipText}>
            {[t(view.config.team ? 'okey.badge.team' : 'okey.badge.single'), t('okey.badge.hand', { no: view.handNo, total: view.config.hands })].join(' · ')}
          </Text>
        </Pressable>
      )}
      {L.turn ? null : <Round rect={L.scores} icon="podium-outline" label={t('okey.table.scores')} onPress={() => setScoreOpen(true)} />}
      <Round rect={L.chat} icon="chatbubble-ellipses-outline" label={t('okey.table.chat')} onPress={onChat} />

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
          {mine ? <LinearGradient colors={[TABLE_ART.goldHi, TABLE_ART.goldLow]} style={StyleSheet.absoluteFill} /> : null}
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

      {/* the rack last: a tile under the finger goes over everything */}
      <View style={abs(L.rack)}>
        <RackView rack={rack} okey={view.okey} metrics={L.metrics} below={height - L.rack.y - L.rack.h} selected={selected} islek={islek} canThrow={acting}
          throwAt={{ x: L.discard[0].x + L.discard[0].w / 2 - L.rack.x - L.metrics.tileW / 2, y: L.discard[0].y + L.discard[0].h / 2 - L.rack.y - L.metrics.tileH / 2 }}
          onSelect={setSelected} onRack={(next) => session.setRack(next)} onThrow={throwTile} over={overTable} onCarry={mayAdd ? onCarry : undefined} onBlocked={() => undefined} />
      </View>
      {ready.map((g) => <ReadyLine key={g.slot} {...readyEnds(L, g.slot, g.len)} />)}
      {mayAdd && L.grid ? <MeldTargets melds={view.melds} grid={L.grid} aims={aims} any={canAdd} over={carried?.over ?? null} onAdd={onPlace} /> : null}

      {!state.connected ? <View pointerEvents="none" style={[styles.offline, { left: L.menu.x + L.menu.w - 12, top: L.menu.y + L.menu.h - 12 }]}><Icon name="cloud-offline-outline" size={13} color={TABLE_ART.hurry} /></View> : null}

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

/** What a seat has thrown: the newest tile, in classic with the two before it peeping out from under it. */
function Discards({ pile, rel, rect, fan, okey }: { pile: readonly TileId[]; rel: Rel; rect: Rect; fan: number; okey: TableState['view']['okey'] }) {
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
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={action} accessibilityState={{ disabled: !chosen }} disabled={!chosen} onPress={onPress} hitSlop={6} style={[abs(rect), styles.drop, on ? styles.dropOn : null, empty && on && styles.dropFill]}>
      {chosen ? <Blink radius={10} /> : null}
      {on && label ? <View style={styles.dropPill} pointerEvents="none"><Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={styles.dropText}>{label}</Text></View> : null}
      {on && !label && empty ? <Icon name="arrow-down" size={18} color={TABLE_ART.drop} /> : null}
    </Pressable>
  );
}

function Label({ rect, text }: { rect: Rect; text: string }) {
  return <View pointerEvents="none" style={abs(rect)}><Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.label}>{text}</Text></View>;
}

function Round({ rect, icon, label, onPress }: { rect: Rect; icon: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[abs(rect), styles.round, { borderRadius: Math.min(rect.w / 2, rect.h * 0.42) }]}><Icon name={icon} size={Math.round(Math.min(rect.w * 0.52, rect.h * 0.72))} color={TABLE_ART.text} /></Pressable>;
}

/** A wooden button beside the rack: dimmed while it cannot be used, golden when it is the thing to do (only on tables with the helper). */
function Key({ rect, icon, label, off, go, onPress }: { rect: Rect; icon: IconName; label: string; off?: boolean; go?: boolean; onPress: () => void }) {
  const gold = go === true && off !== true;
  const ink = gold ? TABLE_ART.onGold : TABLE_ART.text;
  // a long word is written smaller, never broken in two
  const words = label.split(' ');
  const longest = Math.max(...words.map((w) => w.length));
  const size = Math.max(8, Math.min(12.5, rect.w * 0.163, (rect.w - 6) / (longest * 0.74)));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off === true }} disabled={off} onPress={onPress} style={[abs(rect), styles.key, gold && styles.keyGold, off && styles.keyOff]}>
      <LinearGradient colors={gold ? [TABLE_ART.goldHi, TABLE_ART.goldLow] : [...TABLE_ART.button]} style={StyleSheet.absoluteFill} />
      <View><Icon name={icon} size={Math.round(Math.min(20, rect.h * 0.32))} color={gold ? TABLE_ART.onGold : TABLE_ART.accent} /></View>
      <Text variant="caption" numberOfLines={Math.min(2, words.length)} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.keyText, { color: ink, fontSize: size, lineHeight: Math.round(size * 1.22) }]}>{label}</Text>
    </Pressable>
  );
}

/** The green line under a finished set or run on the rack (tables with the helper). */
function ReadyLine({ from, to }: { from: Rect; to: Rect }) {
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

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  empty: { borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(3,22,32,0.2)' },
  frame: { position: 'absolute', left: -7, right: -7, top: -7, bottom: -8, borderRadius: 12, padding: 3 },
  frameIn: { flex: 1, borderRadius: 9, backgroundColor: 'rgba(10,30,40,0.92)' },
  pileCount: { minWidth: 26, height: 21, paddingHorizontal: 6, borderRadius: 11, backgroundColor: TABLE_ART.pile, alignItems: 'center', justifyContent: 'center' },
  pileCountLow: { position: 'absolute', bottom: '12%', height: 17 },
  pileText: { color: TABLE_ART.text, fontSize: 12, lineHeight: 16, fontWeight: '800' },
  label: { color: TABLE_ART.label, fontSize: 9.5, lineHeight: 12.5, textAlign: 'center' },
  round: { alignItems: 'center', justifyContent: 'center', backgroundColor: TABLE_ART.plate, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  chip: { alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: TABLE_ART.plate, borderWidth: 1, borderColor: TABLE_ART.plateEdge, paddingHorizontal: 3 },
  chipWide: { paddingHorizontal: 10 },
  chipText: { color: TABLE_ART.accent, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  okeyIs: { flexDirection: 'row', gap: 6, paddingHorizontal: 10 },
  okeyDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)' },
  hint: { borderRadius: 13, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: TABLE_ART.plate, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  hintText: { color: TABLE_ART.text, fontSize: 10.5, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
  hintOn: { color: TABLE_ART.onGold, fontWeight: '700' },
  drop: { borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  dropOn: { borderWidth: 2, borderColor: TABLE_ART.drop },
  dropFill: { backgroundColor: TABLE_ART.dropFill },
  dropText: { color: TABLE_ART.onGold, fontSize: 9.5, lineHeight: 13, fontWeight: '700', textAlign: 'center' },
  dropPill: { position: 'absolute', top: -19, left: -14, right: -14, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: TABLE_ART.goldHi },
  key: { borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 3, borderWidth: 1, borderColor: TABLE_ART.buttonEdge },
  keyGold: { borderColor: TABLE_ART.goldEdge },
  keyOff: { opacity: 0.55 },
  keyText: { fontWeight: '700', textAlign: 'center' },
  ready: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: RACK_ART.ready },
  offline: { position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: TABLE_ART.bgB, alignItems: 'center', justifyContent: 'center' },
  bannerWrap: { position: 'absolute', left: 0, right: 0, top: 64, alignItems: 'center' },
  banner: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14, backgroundColor: TABLE_ART.text, maxWidth: 460 },
  bannerText: { color: TABLE_ART.bg, fontWeight: '700', textAlign: 'center' },
});
