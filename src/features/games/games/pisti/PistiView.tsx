import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { Burst } from '../../kit/Burst';
import { CARD_RATIO, CardFace, SuitMark, type BackStyle, type CardStyle } from '../../kit/cards/CardFace';
import { CardLayer, type Spot, type Sprite } from '../../kit/cards/CardLayer';
import { JACK, rankOf } from '../../kit/cards/cards';
import { cardName } from '../../kit/cards/cardName';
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

import { BREAK_MS, sideOf, type PistiEvent, type Tally, type View as Match } from './engine/engine';
import { pistiKit } from './kit';
import { Deck } from './view/Deck';
import { fromView, land, sweep, type Shown } from './view/shown';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  table: { flex: 1, minHeight: 0, overflow: 'hidden' as const },
  foot: { paddingHorizontal: 12, paddingTop: 8, gap: 8, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '32%' as const, alignItems: 'center' as const },
  boom: { paddingHorizontal: 30, paddingVertical: 10, borderRadius: t.radius.xl, borderWidth: 4, borderColor: t.colors.warning, backgroundColor: t.colors.primary, alignItems: 'center' as const, transform: [{ rotate: '-5deg' }] },
  chip: { position: 'absolute' as const, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 2, backgroundColor: withAlpha(t.colors.background, 0.78) },
  sheet: { position: 'absolute' as const, left: 12, right: 12, top: 8, maxHeight: '97%' as const, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.97), padding: 14 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 30, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  cell: { flex: 1, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
  name: { flex: 1.5 },
  peek: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6 },
});

/** A small steady disorder per card, so a pile looks thrown and still never jumps. */
const mess = (card: number, i: number): { dx: number; dy: number; rot: number } => {
  const n = Math.imul(card + 7, 2654435761) >>> 0;
  return { dx: ((n % 17) - 8) + i * 1.2, dy: (((n >> 5) % 13) - 6) - i * 0.8, rot: ((n >> 9) % 41) - 20 };
};
const ROWS = ['cards', 'most', 'aces', 'jacks', 'clubs', 'diamonds', 'bonus'] as const;
const pointsOf = (x: Tally, k: (typeof ROWS)[number]): number => (k === 'cards' ? x.cards : x[k]);

export function PistiView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(pistiKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.players.includes(me);
  const meId = seated ? me! : v.players[0]!;
  const n = v.players.length;
  const style = options.face as CardStyle;
  const back = options.back as BackStyle;
  const four = options.fourColors === true;

  const [box, setBox] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(() => fromView(v));
  const [gone, setGone] = useState<{ cards: { card: number; i: number }[]; by: string; seq: number } | null>(null);
  const [call, setCall] = useState<{ k: number; text: string; sub: string; big: boolean } | null>(null);
  const [dealt, setDealt] = useState(0);
  const later = useLater();
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const FLY = ms(330);
  const HOLD = ms(420);
  const length = (e: PistiEvent): number => (e.kind === 'deal' ? ms(620) + 240 : e.kind === 'card' ? (e.takes ? FLY + HOLD + ms(e.bonus ? 900 : 330) : FLY + 60) : e.kind === 'sweep' ? ms(700) : 500);
  const clear = (e: PistiEvent) => {
    setShown((s) => { setGone({ cards: s.pile.map((x, i) => ({ card: x.card, i })), by: e.by, seq: e.seq }); return sweep(s, e, sideOf(v, e.by)); });
    audio.play('trick', { volume: 0.8 });
  };
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    setShown((s) => land(s, e));
    if (e.kind === 'deal') {
      setGone(null);
      setDealt(e.seq);
      audio.play('shuffle', { volume: 0.7 });
    } else if (e.kind === 'card') {
      if (hand.thrown !== e.card) audio.play('card', { rate: 0.94 + Math.random() * 0.12 });
      hand.clear();
      if (!e.takes) return;
      if (e.bonus) later(() => {
        audio.play('pisti');
        feel('good');
        setCall({ k: e.seq, text: t(e.bonus === 20 ? 'arcade.pisti.jackPisti' : 'arcade.pisti.pisti'), sub: t('arcade.pisti.plus', { name: name(e.by), count: e.bonus! }), big: true });
      }, FLY);
      later(() => { clear(e); if (e.by === me && !e.bonus) feel('hit'); }, FLY + HOLD + ms(e.bonus ? 500 : 0));
    } else if (e.kind === 'sweep') {
      setCall({ k: e.seq, text: t('arcade.pisti.lastPile'), sub: name(e.by), big: false });
      later(() => clear(e), ms(250));
    }
  }, (e) => {
    if (e.kind === 'hand' && over) { const won = v.sides[v.points.indexOf(Math.max(...v.points))]!.includes(me ?? ''); audio.play(won || !seated ? 'win' : 'lose'); feel(won ? 'good' : 'heavy'); } else if (e.kind === 'hand') audio.play('good');
  });
  const busy = now !== null || coming.length > 0;
  useEffect(() => { if (!busy) setShown(fromView(v)); }, [busy, v]);
  const table = busy ? shown : fromView(v);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const myTurn = playing && seated && v.phase === 'play' && v.turn === me && !busy && !pending;
  const hand = useThrown(myTurn, (card) => send({ type: 'card', card }), options.confirm);
  const waitingDeal = coming.some((e) => e.kind === 'deal' && e !== now);
  const mine = useMemo(() => {
    const out = coming.filter((e) => e.kind === 'card' && e.by === meId && e !== now).map((e) => e.card!);
    return [...(waitingDeal ? [] : v.mine), ...out].filter((c) => c !== hand.thrown);
  }, [coming, now, waitingDeal, v.mine, hand.thrown, meId]);
  const top = table.pile.at(-1)?.card;
  const takesIt = (c: number) => top !== undefined && (rankOf(c) === JACK || (top >= 0 && rankOf(top) === rankOf(c)));

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.seq, audio, feel]);

  // Places: my hand below, the others around the cloth, the pile in the middle.
  const { w, h } = box;
  const cw = Math.min(82, (w - 40) / 4.3, h * 0.17);
  const ch = cw * CARD_RATIO;
  const at = v.players.indexOf(meId);
  const others = Array.from({ length: n - 1 }, (_, i) => v.players[(at + 1 + i) % n]!);
  const places: Spot[] = n === 2 ? [{ x: w * 0.5, y: h * 0.12 }] : n === 3 ? [{ x: w * 0.78, y: h * 0.12 }, { x: w * 0.22, y: h * 0.12 }] : [{ x: w - 54, y: h * 0.4 }, { x: w * 0.5, y: h * 0.1 }, { x: 54, y: h * 0.4 }];
  const seatOf = (id: string): Spot => (id === meId ? { x: w * 0.5, y: h + ch * 0.4 } : (places[others.indexOf(id)] ?? { x: w / 2, y: 0 }));
  const middle = { x: w / 2, y: h * (n === 4 ? 0.45 : 0.44) };
  const deck: Spot = n === 4 ? { x: w * 0.5 + cw * 1.05, y: middle.y - ch * 0.62, scale: 0.5, rot: 14 } : { x: w * 0.17, y: middle.y, scale: 0.72, rot: -8 };
  const handY = h - ch / 2 - 14;
  const sprites: Sprite[] = [];
  const onPile = (card: number, i: number): Spot => {
    const covered = card < 0;
    const m = options.messy ? mess(covered ? i * 9 : card, covered ? 0 : i) : { dx: Math.min(i, 12) * 2.4 - 8, dy: 0, rot: 0 };
    return { x: middle.x + m.dx, y: middle.y + m.dy, rot: m.rot };
  };
  if (w > 0) {
    const pile = hand.thrown !== null && !table.pile.some((x) => x.card === hand.thrown) ? [...table.pile, { card: hand.thrown, by: meId }] : table.pile;
    pile.forEach((x, i) => {
      // Far below the top nothing can be seen: only the last cards are drawn.
      if (i < pile.length - 9) return;
      const key = x.card < 0 ? `x${i}` : `c${x.card}`;
      const from = x.by ? { ...seatOf(x.by), scale: 0.5, rot: 0 } : dealt > 0 ? { ...deck } : undefined;
      sprites.push({ key, card: x.card, ...onPile(x.card, i), z: 10 + i, from, label: i === pile.length - 1 && x.card >= 0 ? t('arcade.pisti.topCard', { card: cardName(t, x.card) }) : undefined });
    });
    if (gone) gone.cards.forEach((x) => { if (x.i >= gone.cards.length - 9 && !pile.some((p) => p.card === x.card && x.card >= 0)) sprites.push({ key: x.card < 0 ? `x${x.i}` : `c${x.card}`, card: x.card, ...seatOf(gone.by), scale: 0.35, rot: 0, opacity: 0, z: 40 + x.i }); });
    mine.forEach((c, i) => {
      const k = i - (mine.length - 1) / 2;
      const up = hand.raised === c;
      sprites.push({
        key: `c${c}`, card: c, x: w / 2 + k * (cw + 7), y: handY + Math.abs(k) * 5 - (up ? 24 : options.glow && myTurn && options.hints && takesIt(c) ? 12 : 0), rot: k * 3.2, z: 60 + i, from: { ...deck, rot: 0 }, flip: true, delay: ms(70) * i,
        live: myTurn, label: t(takesIt(c) ? 'arcade.pisti.cardTakes' : 'arcade.kit.card', { card: cardName(t, c) }),
      });
    });
    for (let i = 0; i < Math.min(3, Math.ceil(v.stock / 8)); i += 1) sprites.push({ key: `d${i}`, card: -1, ...deck, x: deck.x + i * 1.5, y: deck.y - i * 2, z: 2 + i });
  }

  const pause = v.phase === 'break' && !busy;
  const ending = (v.phase === 'break' || over) && !busy && v.tally !== null;
  const win = v.points.indexOf(Math.max(...v.points));
  const sideName = (i: number) => v.sides[i]!.map((p) => name(p)).join(' + ');
  const title = over ? t('games.results.won', { name: sideName(win) }) : pause ? t('arcade.pisti.handOver', { hand: v.hand }) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const open = table.pile.length;
  const line = pause || over ? t('arcade.pisti.target', { target: v.target }) : options.hints && myTurn ? (hand.raised !== null ? t('arcade.kit.againHint') : open === 0 ? t('arcade.pisti.emptyHint') : mine.some(takesIt) ? t('arcade.pisti.takeHint') : t('arcade.pisti.playHint')) : t('arcade.pisti.left', { count: v.stock });
  const score = (id: string) => v.points[sideOf(v, id)]!;
  const sum = (id: string) => t('arcade.pisti.seatLine', { points: score(id), cards: table.piles[sideOf(v, id)] ?? 0 });

  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={<TimeRing deadline={session.deadline} offset={offset} total={v.phase === 'break' ? BREAK_MS / 1000 : v.seconds} />} />
      <View style={styles.table} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {w > 0 ? <Deck w={w} h={h} scene={String(options.scene)} /> : null}
        {w > 0 ? others.map((id, i) => (
          <Chair
            key={id} flip={places[i]!.x > w * 0.6} x={places[i]!.x} y={places[i]!.y} person={session.players.find((p) => p.id === id)} name={name(id)} line={sum(id)} active={v.turn === id && v.phase === 'play' && !busy} out={v.gone.includes(id)}
            cards={waitingDeal ? 0 : (v.counts[id] ?? 0)} back={back} motion={motion} badge={(table.hits[sideOf(v, id)]?.length ?? 0) > 0 && v.sides[sideOf(v, id)]![0] === id ? `P${table.hits[sideOf(v, id)]!.length}` : undefined}
          />
        )) : null}
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: ch + 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }} pointerEvents="none">
          <View style={[styles.chip, { position: 'relative' }]}><Text variant="captionStrong">{`${seated ? t('games.results.you') : name(meId)} · ${sum(meId)}`}</Text></View>
          {(table.hits[sideOf(v, meId)]?.length ?? 0) > 0 ? <View style={{ flexDirection: 'row' }}>{table.hits[sideOf(v, meId)]!.slice(-4).map((c) => <View key={c} style={{ marginLeft: -10, transform: [{ rotate: '90deg' }] }}><CardFace card={c} width={26} style="big" four={four} /></View>)}</View> : null}
        </View>
        {options.counter && open > 0 ? <View style={[styles.chip, { left: middle.x + cw * 0.72, top: middle.y + ch * 0.38 }]} pointerEvents="none"><Text variant="captionStrong">{t('arcade.pisti.pileCount', { count: open })}</Text></View> : null}
        {w > 0 ? <CardLayer sprites={sprites} width={cw} ms={FLY} style={style} four={four} back={back} onPlay={(c, thrown) => { const r = hand.play(c, thrown); if (r === 'played') { audio.play('card', { rate: 0.96 + Math.random() * 0.1 }); feel('pick'); } else if (r === 'raised') { audio.play('tap', { volume: 0.5 }); feel('tap'); } }} /> : null}
        {call && !ending ? (
          <View style={styles.call} pointerEvents="none">
            {call.big ? <Burst k={call.k} still={!motion} items={Array.from({ length: 12 }, (_, i) => <SuitMark key={i} suit={i % 4} size={30} color={i % 2 ? colors.warning : '#FFFFFF'} />)} /> : null}
            <Pop k={call.k} hold={1000} still={!motion}>
              <View style={call.big ? styles.boom : [styles.chip, { position: 'relative', paddingHorizontal: 22, paddingVertical: 10 }]}>
                <Text variant="title" style={call.big ? { fontSize: 44, lineHeight: 54, color: colors.onPrimary } : null}>{call.text}</Text>
                <Text variant="captionStrong" style={call.big ? { color: colors.onPrimary } : null}>{call.sub}</Text>
              </View>
            </Pop>
          </View>
        ) : null}
        {ending ? (
          <Pop k={v.hand} still={!motion} style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.line}>
                <Text variant="heading" style={styles.name}>{t('arcade.pisti.tally')}</Text>
                {v.sides.map((_, i) => <Text key={i} variant="captionStrong" numberOfLines={2} style={styles.cell}>{sideName(i)}</Text>)}
              </View>
              {ROWS.map((k) => (
                <View key={k} style={styles.line}>
                  <Text variant="caption" tone="secondary" style={styles.name}>{t(`arcade.pisti.row_${k}`)}</Text>
                  {v.tally!.map((x, i) => <Text key={i} variant="body" style={[styles.cell, k !== 'cards' && pointsOf(x, k) > 0 ? { color: colors.primaryInk, fontWeight: '700' } : { color: colors.textSecondary }]}>{k === 'cards' ? pointsOf(x, k) : pointsOf(x, k) > 0 ? `+${pointsOf(x, k)}` : '–'}</Text>)}
                </View>
              ))}
              <View style={styles.line}>
                <Text variant="bodyStrong" style={styles.name}>{t('arcade.pisti.row_total')}</Text>
                {v.tally!.map((x, i) => <Text key={i} variant="bodyStrong" style={styles.cell}>{`+${x.total}`}</Text>)}
              </View>
              <View style={[styles.line, { borderBottomWidth: 0, minHeight: 46 }]}>
                <Text variant="heading" style={styles.name}>{t('arcade.pisti.row_points')}</Text>
                {v.points.map((x, i) => <Text key={i} variant="heading" style={[styles.cell, { fontSize: 26, lineHeight: 34, color: i === win ? colors.warning : colors.text }]}>{x}</Text>)}
              </View>
            </ScrollView>
          </Pop>
        ) : null}
      </View>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 10 }]}>
        <StageNotice error={error} connection={connection} watching={!playing && !over} />
        {pause && playing && seated ? <Button fullWidth disabled={v.ready.includes(me!)} label={v.ready.includes(me!) ? t('arcade.kit.waitingOthers') : t('arcade.pisti.nextHand')} onPress={() => void send({ type: 'next' })} /> : null}
        {v.peek && !ending && options.hints ? (
          <View style={styles.peek} accessible accessibilityLabel={t('arcade.pisti.peek')}>
            <Text variant="caption" tone="secondary">{t('arcade.pisti.peek')}</Text>
            {v.peek.map((c) => <CardFace key={c} card={c} width={24} style="big" four={four} />)}
          </View>
        ) : null}
      </View>
      {kit.sheet}
    </View>
  );
}
