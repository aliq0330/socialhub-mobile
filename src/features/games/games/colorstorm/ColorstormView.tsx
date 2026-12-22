import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { Burst } from '../../kit/Burst';
import { CARD_RATIO } from '../../kit/cards/CardFace';
import { CardLayer, type Pack, type Spot, type Sprite } from '../../kit/cards/CardLayer';
import { Chair } from '../../kit/cards/Chair';
import { useLater, useThrown } from '../../kit/cards/useThrown';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { GUST, HAIL, HURRICANE, STORM, WHIRL, colorOf, isWild, valueOf } from './engine/cards';
import { BREAK_MS, fits, type StormEvent, type View as Match } from './engine/engine';
import { colorstormKit } from './kit';
import { GLOW } from './skins';
import { fan, fromView, land, seats, type Shown } from './view/shown';
import { Sky, Whirl } from './view/Sky';
import { ELEMENTS, ElementMark, StormBack, StormCard } from './view/StormCard';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  table: { flex: 1, minHeight: 0, overflow: 'hidden' as const },
  foot: { paddingHorizontal: 12, paddingTop: 8, gap: 8, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '26%' as const, alignItems: 'center' as const },
  boom: { paddingHorizontal: 30, paddingVertical: 10, borderRadius: t.radius.xl, borderWidth: 4, backgroundColor: withAlpha(t.colors.background, 0.92), alignItems: 'center' as const, transform: [{ rotate: '-4deg' }] },
  mine: { position: 'absolute' as const, left: 10, right: 10 },
  chip: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: withAlpha(t.colors.background, 0.8), flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  catch: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  veil: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.72), gap: 14 },
  sheet: { position: 'absolute' as const, left: 12, right: 12, top: 8, maxHeight: '97%' as const, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.97), padding: 14 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, minHeight: 48, borderBottomWidth: 1, borderBottomColor: t.colors.border },
});

const COLOR_KEYS = ['arcade.colorstorm.color0', 'arcade.colorstorm.color1', 'arcade.colorstorm.color2', 'arcade.colorstorm.color3'] as const;
const SIGN_KEYS = ['arcade.colorstorm.sign10', 'arcade.colorstorm.sign11', 'arcade.colorstorm.sign12', 'arcade.colorstorm.sign13', 'arcade.colorstorm.sign14'] as const;

/** A small steady disorder per card. */
const mess = (card: number): { dx: number; dy: number; rot: number } => { const n = Math.imul(card + 11, 2654435761) >>> 0; return { dx: (n % 15) - 7, dy: ((n >> 5) % 13) - 6, rot: ((n >> 9) % 37) - 18 }; };
/** A quarter of the colour wheel, pointing up. */
const WEDGE = 'M0 0L-60 -60A85 85 0 0 1 60 -60Z';

export function ColorstormView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(colorstormKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.players.includes(me);
  const meId = seated ? me! : v.players[0]!;
  const packId = String(options.pack);
  const coverId = String(options.cover);
  const pack = useMemo<Pack>(() => ({ face: (card, width) => <StormCard card={card} width={width} pack={packId} />, back: (width) => <StormBack width={width} cover={coverId} /> }), [packId, coverId]);

  const [box, setBox] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(() => fromView(v));
  const [call, setCall] = useState<{ k: number; text: string; sub: string; color: string; element: number } | null>(null);
  const [flight, setFlight] = useState<{ seq: number; to: string; n: number } | null>(null);
  const [asking, setAsking] = useState<number | null>(null);
  const [dealt, setDealt] = useState(0);
  const later = useLater();
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const element = (c: number) => t(COLOR_KEYS[c]!);
  const nameOf = (card: number): string => {
    const n = valueOf(card);
    const sign = n < 10 ? String(n) : t(SIGN_KEYS[n - 10]!);
    return isWild(card) ? sign : t('arcade.colorstorm.cardName', { color: element(colorOf(card)), sign });
  };

  const FLY = ms(320);
  const length = (e: StormEvent): number => (e.kind === 'deal' ? ms(700) + 200 : e.kind === 'card' ? FLY + (valueOf(e.card!) >= GUST ? ms(420) : 90) : e.kind === 'draw' ? ms(420) + 120 : e.kind === 'caught' ? ms(500) : e.kind === 'skip' ? ms(260) : e.kind === 'round' ? ms(500) : 40);
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    setShown((s) => land(s, e, v.gone));
    if (e.kind === 'deal') { setDealt(e.seq); setCall(null); audio.play('shuffle', { volume: 0.7 }); }
    else if (e.kind === 'shuffle') audio.play('shuffle', { volume: 0.6 });
    else if (e.kind === 'card') {
      const n = valueOf(e.card!);
      if (hand.thrown !== e.card) audio.play('card', { rate: 0.94 + Math.random() * 0.12 });
      hand.clear();
      later(() => {
        if (n === GUST) audio.play('gust');
        else if (n === WHIRL) { audio.play('whirl'); setCall({ k: e.seq, text: t('arcade.colorstorm.sign11'), sub: t('arcade.colorstorm.turned'), color: GLOW[e.color!]!, element: e.color! }); }
        else if (n === HAIL) audio.play('hail');
        else if (n === STORM || n === HURRICANE) { audio.play('thunder'); feel('heavy'); setCall({ k: e.seq, text: element(e.color!), sub: t(e.by === me ? 'arcade.colorstorm.choseYou' : 'arcade.colorstorm.chose', { name: name(e.by) }), color: GLOW[e.color!]!, element: e.color! }); }
      }, FLY);
    } else if (e.kind === 'draw') {
      setFlight({ seq: e.seq, to: e.by, n: Math.min(5, e.count!) });
      audio.play('deal', { volume: 0.7 });
      if (e.why === 'debt') { setCall({ k: e.seq, text: `+${e.count}`, sub: t(e.by === me ? 'arcade.colorstorm.drewYou' : 'arcade.colorstorm.drew', { name: name(e.by), count: e.count! }), color: colors.danger, element: shown.color }); if (e.by === me) feel('bad'); }
    } else if (e.kind === 'skip') setCall({ k: e.seq, text: t('arcade.colorstorm.sign10'), sub: t(e.by === me ? 'arcade.colorstorm.skippedYou' : 'arcade.colorstorm.skipped', { name: name(e.by) }), color: GLOW[shown.color]!, element: shown.color });
    else if (e.kind === 'last') { audio.play('last'); feel(e.by === me ? 'good' : 'tap'); setCall({ k: e.seq, text: t('arcade.colorstorm.last'), sub: name(e.by), color: colors.primary, element: shown.color }); }
    else if (e.kind === 'caught') { audio.play('caught'); feel('heavy'); setCall({ k: e.seq, text: t('arcade.colorstorm.caught'), sub: t(e.by === me ? 'arcade.colorstorm.caughtByYou' : 'arcade.colorstorm.caughtBy', { name: name(e.by) }), color: colors.danger, element: shown.color }); }
    else if (e.kind === 'round') { const mine = e.by === me || !seated; audio.play(over ? (Math.max(...Object.values(v.points)) === v.points[meId] || !seated ? 'win' : 'lose') : mine ? 'good' : 'turn'); feel(mine ? 'good' : 'heavy'); }
  }, () => undefined);
  const busy = now !== null || coming.length > 0;
  useEffect(() => { if (!busy) setShown(fromView(v)); }, [busy, v]);
  const table = busy ? shown : fromView(v);
  const color = table.color;

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const myTurn = playing && seated && v.phase === 'play' && v.turn === me && !busy && !pending;
  const chosen = useRef(0);
  const says = useRef(false);
  const [shout, setShout] = useState(false);
  const hand = useThrown(myTurn, (card) => send({ type: 'card', card, ...(isWild(card) ? { color: chosen.current } : {}), last: says.current }), options.confirm);
  const top = v.pile.at(-1)!;
  const can = (c: number) => (v.drawn === null || v.drawn === c) && fits(c, top, v.color, v.debt, v.stack);
  const waitingDeal = coming.some((e) => e.kind === 'deal' && e !== now);
  const mine = useMemo(() => (waitingDeal ? [] : v.mine).filter((c) => c !== hand.thrown), [waitingDeal, v.mine, hand.thrown]);
  const playable = myTurn ? v.mine.filter(can) : [];

  // Saying "last card" may be done before the card is thrown: the next throw carries it.
  useEffect(() => { if (v.mine.length !== 2) { says.current = false; setShout(false); } }, [v.mine.length]);
  useEffect(() => { if (!myTurn) setAsking(null); }, [myTurn]);
  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.seq, audio, feel]);

  const throwCard = (c: number, sure: boolean) => {
    if (!myTurn) return;
    if (!can(c)) { audio.play('bad', { volume: 0.5 }); feel('bad'); return; }
    if (isWild(c)) { setAsking(c); audio.play('tap'); feel('pick'); return; }
    const r = hand.play(c, sure);
    if (r === 'played') { audio.play('card', { rate: 0.96 + Math.random() * 0.1 }); feel('pick'); } else if (r === 'raised') { audio.play('tap', { volume: 0.5 }); feel('tap'); }
  };
  const choose = (c: number) => {
    if (asking === null) return;
    chosen.current = c;
    setAsking(null);
    if (hand.play(asking, true) === 'played') { audio.play('card'); feel('pick'); }
  };
  const draw = () => { if (myTurn && v.drawn === null) { feel('tap'); void send({ type: 'draw' }); } };
  const canShout = playing && seated && v.phase === 'play' && !v.called.includes(me!) && ((v.mine.length === 2 && v.turn === me) || (v.mine.length === 1 && v.open === me));
  const sayLast = () => { if (v.mine.length === 1) { void send({ type: 'last' }); return; } says.current = !says.current; setShout(says.current); audio.play('tap'); feel('pick'); };
  const prey = playing && seated && v.phase === 'play' && v.open !== null && v.open !== me && !busy ? v.open : null;

  /* Places. */
  const { w, h } = box;
  const cw = Math.min(80, (w - 40) / 4.4, h * 0.155);
  const ch = cw * CARD_RATIO;
  const n = v.players.length;
  const at = v.players.indexOf(meId);
  const others = Array.from({ length: n - 1 }, (_, i) => v.players[(at + 1 + i) % n]!);
  const places = seats(n - 1).map(([x, y]) => ({ x: x * w, y: y * h + 18 }));
  const seatOf = (id: string): Spot => (id === meId ? { x: w * 0.5, y: h + ch * 0.4 } : (places[others.indexOf(id)] ?? { x: w / 2, y: 0 }));
  const middle = { x: w / 2 + cw * 0.5, y: h * 0.46 };
  const deck: Spot = { x: w / 2 - cw * 0.78, y: h * 0.46, scale: 0.82, rot: -5 };
  const spots = fan(mine.length, w, h, cw, ch);
  const sprites: Sprite[] = [];
  if (w > 0) {
    for (let i = 0; i < Math.min(4, Math.ceil(v.stock / 12)); i += 1) sprites.push({ key: `d${i}`, card: -1, ...deck, x: deck.x - i * 1.4, y: deck.y - i * 2.2, z: 2 + i });
    const pile = hand.thrown !== null && !table.pile.some((x) => x.card === hand.thrown) ? [...table.pile, { card: hand.thrown, by: meId }] : table.pile;
    pile.forEach((x, i) => {
      const m = options.messy ? mess(x.card) : { dx: 0, dy: 0, rot: 0 };
      sprites.push({ key: `c${x.card}`, card: x.card, x: middle.x + m.dx, y: middle.y + m.dy, rot: m.rot, scale: 1.12, z: 10 + i, from: x.by ? { ...seatOf(x.by), scale: 0.5, rot: 0 } : dealt > 0 ? { ...deck } : undefined, label: i === pile.length - 1 ? t('arcade.colorstorm.topCard', { card: nameOf(x.card), color: element(color) }) : undefined });
    });
    mine.forEach((c, i) => {
      const s = spots[i]!;
      const ok = myTurn && can(c);
      const up = hand.raised === c || asking === c || v.drawn === c;
      sprites.push({ key: `c${c}`, card: c, x: s.x, y: s.y - (up ? 26 : ok && options.glow && options.hints ? 13 : 0), rot: s.rot, z: 60 + i, from: { ...deck, rot: 0 }, flip: true, delay: ms(45) * (dealt > 0 ? i : 0), live: myTurn, dim: myTurn && !ok && options.glow === true, label: ok ? t('arcade.kit.card', { card: nameOf(c) }) : nameOf(c) });
    });
    if (flight && flight.to !== meId) for (let i = 0; i < flight.n; i += 1) sprites.push({ key: `f${flight.seq}-${i}`, card: -1, ...seatOf(flight.to), scale: 0.3, rot: 0, opacity: 0, z: 50 + i, from: { ...deck, rot: 0 }, delay: ms(70) * i });
  }

  const pause = v.phase === 'break' && !busy;
  const ending = (v.phase === 'break' || over) && !busy && v.tally !== null;
  const best = Math.max(...Object.values(v.points));
  const winner = v.players.find((p) => v.points[p] === best)!;
  const title = over ? (winner === me ? t('games.results.youWon') : t('games.results.won', { name: name(winner) })) : pause ? t((v.winner ?? winner) === me ? 'arcade.colorstorm.roundWonYou' : 'arcade.colorstorm.roundWon', { name: name(v.winner ?? winner) }) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over || pause ? t('arcade.colorstorm.round', { n: v.round, all: v.rounds })
    : options.hints && myTurn ? (hand.raised !== null ? t('arcade.kit.againHint') : v.debt > 0 ? t(playable.length > 0 ? 'arcade.colorstorm.debtPass' : 'arcade.colorstorm.debtHint', { count: v.debt }) : v.drawn !== null ? t('arcade.colorstorm.drawnHint') : playable.length === 0 ? t('arcade.colorstorm.noneHint') : t('arcade.colorstorm.playHint', { color: element(v.color) }))
    : t('arcade.colorstorm.now', { color: element(color) });
  const rows = v.tally ? [...v.players].sort((a, b) => v.points[b]! - v.points[a]!) : [];
  const wheel = Math.min(w * 0.72, h * 0.5, 300);

  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? undefined : <TimeRing deadline={session.deadline} offset={offset} total={v.phase === 'break' ? BREAK_MS / 1000 : v.seconds} />} />
      <View style={styles.table} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {w > 0 ? <Sky w={w} h={h} weather={String(options.weather)} color={color} motion={motion} motes={options.motes === true} /> : null}
        {w > 0 && options.ring ? <View style={{ position: 'absolute', left: w / 2 - ch * 1.2, top: h * 0.46 - ch * 1.2 }} pointerEvents="none"><Whirl size={ch * 2.4} dir={table.dir} color={color} motion={motion} /></View> : null}
        {w > 0 ? others.map((id, i) => {
          const c = waitingDeal ? 0 : (table.counts[id] ?? 0);
          return <Chair key={id} wide={n > 6 ? 82 : 96} flip={places[i]!.x > w * 0.55} x={places[i]!.x} y={places[i]!.y} person={session.players.find((p) => p.id === id)} name={name(id)} line={t('arcade.colorstorm.points', { count: v.points[id] ?? 0 })} active={v.turn === id && v.phase === 'play' && !busy} ring={GLOW[color]} out={v.gone.includes(id)} cards={Math.min(c, 8)} drawBack={pack.back} motion={motion} badge={v.gone.includes(id) ? undefined : String(c)} />;
        }) : null}
        {w > 0 ? <CardLayer sprites={sprites} width={cw} ms={FLY} pack={pack} onPlay={throwCard} /> : null}
        {w > 0 && myTurn && v.drawn === null && asking === null ? <Pressable accessibilityRole="button" accessibilityLabel={v.debt > 0 ? t('arcade.colorstorm.drawDebt', { count: v.debt }) : t('arcade.colorstorm.draw')} onPress={draw} style={{ position: 'absolute', left: deck.x - cw * 0.5, top: deck.y - ch * 0.5, width: cw, height: ch }} /> : null}
        {w > 0 ? (
          <View style={[styles.chip, { position: 'absolute', left: middle.x + cw * 0.5, top: middle.y + ch * 0.44, borderWidth: 2, borderColor: GLOW[color] }]} pointerEvents="none">
            <ElementMark color={color} size={20} />
            {v.debt > 0 && !busy ? <Text variant="bodyStrong" style={{ color: colors.danger }}>{`+${v.debt}`}</Text> : null}
          </View>
        ) : null}
        {w > 0 ? <View style={[styles.mine, { bottom: ch * (mine.length > 11 ? 1.55 : 1) + 30, alignItems: Math.max(...places.map((q) => q.y)) + 64 > h - ch - 56 ? 'center' : 'flex-start' }]} pointerEvents="none"><View style={styles.chip}><Text variant="captionStrong">{t('arcade.colorstorm.mine', { name: seated ? t('games.results.you') : name(meId), points: v.points[meId] ?? 0, count: v.counts[meId] ?? 0 })}</Text></View></View> : null}

        {prey ? (
          <View style={[styles.catch, { top: h * 0.46 + ch * 0.95 }]}>
            <Pop k={`p${v.seq}`} still={!motion}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.colorstorm.catchName', { name: name(prey) })} onPress={() => { feel('heavy'); void send({ type: 'catch' }); }} style={({ pressed }) => ({ paddingHorizontal: 26, paddingVertical: 12, borderRadius: 30, backgroundColor: colors.danger, borderWidth: 3, borderColor: '#FFFFFF', transform: [{ scale: pressed ? 0.94 : 1 }], alignItems: 'center' })}>
                <Text variant="heading" style={{ color: colors.background }}>{t('arcade.colorstorm.catch')}</Text>
                <Text variant="captionStrong" style={{ color: colors.background }}>{t('arcade.colorstorm.forgot', { name: name(prey) })}</Text>
              </Pressable>
            </Pop>
          </View>
        ) : null}
        {call && !ending && asking === null ? (
          <View style={styles.call} pointerEvents="none">
            <Burst k={call.k} still={!motion} far={170} items={Array.from({ length: 10 }, (_, i) => <ElementMark key={i} color={call.element} size={22 + (i % 3) * 7} ink={call.color} />)} />
            <Pop k={call.k} hold={ms(850)} still={!motion}>
              <View style={[styles.boom, { borderColor: call.color }]}>
                <Text variant="title" style={{ fontSize: 38, lineHeight: 48, color: call.color }}>{call.text}</Text>
                <Text variant="captionStrong">{call.sub}</Text>
              </View>
            </Pop>
          </View>
        ) : null}
        {asking !== null ? (
          <Pressable style={styles.veil} onPress={() => setAsking(null)} accessibilityLabel={t('common.shared.cancel')}>
            <Text variant="heading">{t('arcade.colorstorm.pick')}</Text>
            <Pop k={asking} still={!motion}>
              <View style={{ width: wheel, height: wheel }}>
                <Svg width={wheel} height={wheel} viewBox="-90 -90 180 180">
                  {[0, 1, 2, 3].map((i) => <G key={i} transform={`rotate(${i * 90})`}><Path d={WEDGE} fill={GLOW[i]} stroke={colors.background} strokeWidth={4} strokeLinejoin="round" /><G transform={`translate(0 -52) rotate(${-i * 90}) scale(1.9)`}><Path d={ELEMENTS[i]!} fill="#FFFFFF" /></G></G>)}
                </Svg>
                {[[0.5, 0.21], [0.79, 0.5], [0.5, 0.79], [0.21, 0.5]].map(([x, y], i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('arcade.colorstorm.pickColor', { color: element(i) })} onPress={() => choose(i)} style={({ pressed }) => ({ position: 'absolute', left: wheel * (x! - 0.18), top: wheel * (y! - 0.18), width: wheel * 0.36, height: wheel * 0.36, borderRadius: wheel, backgroundColor: pressed ? withAlpha('#FFFFFF', 0.35) : 'transparent' })} />)}
              </View>
            </Pop>
          </Pressable>
        ) : null}
        {ending ? (
          <Pop k={v.round} still={!motion} style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text variant="heading" style={{ textAlign: 'center', marginBottom: 6 }}>{t('arcade.colorstorm.round', { n: v.round, all: v.rounds })}</Text>
              {rows.map((p) => {
                const rest = v.shown?.[p] ?? [];
                return (
                  <View key={p} style={styles.line} accessible accessibilityLabel={`${name(p)}, +${v.tally!.gain[p]}, ${v.points[p]}`}>
                    <View style={{ flex: 1.2, minWidth: 0 }}><Text variant="bodyStrong" numberOfLines={1}>{name(p)}</Text><Text variant="caption" tone="secondary" numberOfLines={1}>{v.tally!.left[p] === 0 && rest.length === 0 ? (v.winner === p ? t('arcade.colorstorm.empty') : '–') : t('arcade.colorstorm.leftPoints', { count: v.tally!.left[p]! })}</Text></View>
                    <View style={{ flex: 1.3, flexDirection: 'row', overflow: 'hidden' }}>{rest.slice(0, 8).map((c) => <View key={c} style={{ width: rest.length > 5 ? 11 : 18 }}><StormCard card={c} width={24} pack={packId} /></View>)}</View>
                    <Text variant="bodyStrong" style={{ width: 52, textAlign: 'right', color: v.tally!.gain[p]! > 0 ? colors.success : colors.textMuted, fontVariant: ['tabular-nums'] }}>{v.tally!.gain[p]! > 0 ? `+${v.tally!.gain[p]}` : '0'}</Text>
                    <Text variant="heading" style={{ width: 62, textAlign: 'right', color: v.points[p] === best ? colors.primary : colors.text, fontVariant: ['tabular-nums'] }}>{v.points[p]}</Text>
                  </View>
                );
              })}
            </ScrollView>
          </Pop>
        ) : null}
      </View>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 10 }]}>
        <StageNotice error={error} connection={connection} watching={!playing && !over} />
        {pause && playing && seated ? <Button fullWidth disabled={v.ready.includes(me!)} label={v.ready.includes(me!) ? t('arcade.kit.waitingOthers') : t('arcade.colorstorm.next')} onPress={() => void send({ type: 'next' })} /> : null}
        {v.phase === 'play' && playing && seated ? (
          <View style={styles.row}>
            <View style={styles.grow}>{v.drawn !== null && v.turn === me ? <Button fullWidth variant="secondary" disabled={!myTurn} label={t('arcade.colorstorm.pass')} onPress={() => void send({ type: 'pass' })} /> : <Button fullWidth variant={v.debt > 0 && myTurn ? 'danger' : 'secondary'} disabled={!myTurn} label={v.debt > 0 && v.turn === me ? t('arcade.colorstorm.drawDebt', { count: v.debt }) : t('arcade.colorstorm.draw')} onPress={draw} />}</View>
            <View style={styles.grow}><Button fullWidth disabled={!canShout} label={shout ? t('arcade.colorstorm.lastReady') : t('arcade.colorstorm.last')} onPress={sayLast} /></View>
          </View>
        ) : null}
      </View>
      {kit.sheet}
    </View>
  );
}
