import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { Burst } from '../../kit/Burst';
import { CARD_RATIO, CardFace, SuitMark, suitInk, type BackStyle, type CardStyle } from '../../kit/cards/CardFace';
import { CardLayer, type Spot, type Sprite } from '../../kit/cards/CardLayer';
import { cardName } from '../../kit/cards/cardName';
import { sortHand } from '../../kit/cards/cards';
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

import { BREAK_MS, TRICKS, isCpu, leading, sideOf, type BatakEvent, type View as Match } from './engine/engine';
import { batakKit } from './kit';
import { Club } from './view/Club';
import { apply, fromView, type Shown } from './view/shown';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  table: { flex: 1, minHeight: 0, overflow: 'hidden' as const },
  foot: { paddingHorizontal: 12, paddingTop: 8, gap: 8, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  panel: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const, gap: 10, padding: 14, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.96) },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, justifyContent: 'center' as const },
  bid: { width: 52, height: 48, borderRadius: t.radius.md, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surfaceRaised },
  suit: { width: 66, height: 74, borderRadius: t.radius.lg, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: '#FFFDF6' },
  bubble: { marginTop: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, backgroundColor: t.colors.primary },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '30%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 26, paddingVertical: 12, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.background, 0.95), alignItems: 'center' as const, gap: 4 },
  status: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, alignSelf: 'center' as const, paddingHorizontal: 14, minHeight: 32, borderRadius: 99, backgroundColor: withAlpha(t.colors.background, 0.78) },
  sheet: { position: 'absolute' as const, left: 12, right: 12, top: 8, maxHeight: '97%' as const, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.97), padding: 14 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 34, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  cell: { flex: 1, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
  name: { flex: 1.3 },
});
const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export function BatakView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(batakKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.seats.includes(me);
  const meId = seated ? me! : v.seats[0]!;
  const style = options.face as CardStyle;
  const back = options.back as BackStyle;
  const four = options.fourColors === true;

  const [box, setBox] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(() => fromView(v));
  const [gone, setGone] = useState<{ cards: number[]; by: string } | null>(null);
  const [call, setCall] = useState<{ k: number; text: string; sub?: string; suit?: number; big?: boolean } | null>(null);
  const [peek, setPeek] = useState(false);
  const later = useLater();
  const name = (id: string) => (id === me ? t('games.results.you') : isCpu(id) ? t('arcade.kit.computer', { n: Number(id.slice(4)) }) : personName(session.players.find((p) => p.id === id)));

  const FLY = ms(300);
  const length = (e: BatakEvent): number => (e.kind === 'deal' ? ms(700) + 250 : e.kind === 'bid' ? 560 : e.kind === 'trump' ? 1150 : e.kind === 'card' ? FLY + 40 : e.kind === 'trick' ? ms(620) + FLY : 450);
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    if (e.kind === 'trick') {
      later(() => {
        setShown((s) => { setGone({ cards: s.trick.map((x) => x.card), by: e.by }); return apply(s, e, v.fixed); });
        audio.play('trick', { volume: 0.7 });
        if (e.by === me) feel('hit');
      }, ms(620));
      return;
    }
    setShown((s) => apply(s, e, v.fixed));
    if (e.kind === 'deal') { setGone(null); audio.play('shuffle', { volume: 0.7 }); } else if (e.kind === 'bid') { audio.play(e.value ? 'tap' : 'card', { volume: 0.6 }); } else if (e.kind === 'trump') {
      setCall({ k: e.seq, text: t('arcade.batak.trumpIs', { suit: t(`arcade.kit.suit${e.value as 0}`) }), sub: name(e.by), suit: e.value });
      audio.play('trump');
      feel('good');
    } else if (e.kind === 'card') {
      setGone(null);
      if (hand.thrown !== e.card) audio.play('card', { rate: 0.94 + Math.random() * 0.12 });
      hand.clear();
    } else {
      const mine = e.by === me;
      setCall({ k: e.seq, text: e.value ? t('arcade.batak.made') : t('arcade.batak.sunk'), sub: name(e.by), big: e.value === 1 });
      audio.play(e.value ? 'good' : 'bad');
      if (mine) feel(e.value ? 'good' : 'heavy');
    }
  }, (e) => {
    if (e.kind !== 'hand' || !over) return;
    const won = v.sides[v.points.indexOf(Math.max(...v.points))]!.includes(me ?? '');
    later(() => audio.play(won || !seated ? 'win' : 'lose'), 500);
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
  const myTurn = playing && seated && v.turn === me && !busy && !pending && !over && v.phase !== 'break';
  const canPlay = myTurn && v.phase === 'play';
  const hand = useThrown(canPlay, (card) => send({ type: 'card', card }), options.confirm);
  const waitingDeal = coming.some((e) => e.kind === 'deal' && e !== now);
  const mine = useMemo(() => {
    const out = coming.filter((e) => e.kind === 'card' && e.by === meId && e !== now).map((e) => e.card!);
    return sortHand([...(waitingDeal ? [] : v.mine), ...out].filter((c) => c !== hand.thrown), table.trump);
  }, [coming, now, waitingDeal, v.mine, hand.thrown, meId, table.trump]);

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.seq, audio, feel]);
  // The very last card plays itself.
  const playRef = useRef(hand.play);
  playRef.current = hand.play;
  useEffect(() => {
    if (!canPlay || !options.autoLast || v.mine.length !== 1) return;
    const id = setTimeout(() => playRef.current(v.mine[0]!, true), 550);
    return () => clearTimeout(id);
  }, [canPlay, options.autoLast, v.mine]);

  const { w, h } = box;
  const rows = options.hand === 'rows';
  const cw = rows ? Math.min(70, (w - 20) / 5.6, h * 0.135) : Math.min(74, (w - 20) / 4.4, h * 0.15);
  const ch = cw * CARD_RATIO;
  const at = v.seats.indexOf(meId);
  const others = [1, 2, 3].map((i) => v.seats[(at + i) % 4]!);
  const places: Spot[] = [{ x: w - 52, y: h * 0.2 }, { x: w / 2, y: Math.max(32, h * 0.075) }, { x: 52, y: h * 0.2 }];
  const seatOf = (id: string): Spot => (id === meId ? { x: w / 2, y: h * 0.86 } : places[others.indexOf(id)]!);
  const cy = h * 0.4;
  const lands = (id: string): Spot => { const i = id === meId ? 3 : others.indexOf(id); const d = [[0.62, -4, 7], [0, -0.42 * CARD_RATIO, -3], [-0.62, 4, -8], [0, 0.42 * CARD_RATIO, 2]][i]!; return { x: w / 2 + d[0]! * cw, y: cy + (i === 1 || i === 3 ? d[1]! * cw : d[1]!), rot: d[2]! }; };
  const wins = table.trick.length > 0 ? leading(table.trick, table.trump) : null;
  const sprites: Sprite[] = [];
  if (w > 0) {
    const trick = hand.thrown !== null && !table.trick.some((x) => x.card === hand.thrown) ? [...table.trick, { by: meId, card: hand.thrown }] : table.trick;
    trick.forEach((x, i) => sprites.push({ key: `c${x.card}`, card: x.card, ...lands(x.by), scale: options.hints && wins?.card === x.card && table.trick.length > 1 ? 1.1 : 1, z: 10 + i, from: { ...seatOf(x.by), scale: 0.4 }, label: t('arcade.batak.played', { name: name(x.by), card: cardName(t, x.card) }) }));
    gone?.cards.forEach((c, i) => { if (!trick.some((x) => x.card === c)) sprites.push({ key: `c${c}`, card: c, ...seatOf(gone.by), scale: 0.3, rot: 0, opacity: 0, z: 30 + i }); });
    const upper = rows && mine.length > 7 ? Math.ceil(mine.length / 2) : 0;
    const room = w - 16 - cw;
    mine.forEach((c, i) => {
      const row = i < upper ? 0 : 1;
      const count = row === 0 ? upper : mine.length - upper;
      const k = (row === 0 ? i : i - upper) - (count - 1) / 2;
      const step = Math.min(cw * (rows ? 0.86 : 0.9), room / Math.max(1, count - 1));
      const curve = rows ? 0 : (k * k - ((count - 1) / 2) ** 2) * 0.9;
      const ok = !canPlay || v.legal.includes(c);
      sprites.push({
        key: `c${c}`, card: c, x: w / 2 + k * step, y: h - ch / 2 - 8 - (row === 0 ? ch * 0.58 : 0) + curve - (hand.raised === c ? 20 : 0), rot: rows ? 0 : k * 1.5, z: 50 + i, from: { x: w / 2, y: cy, scale: 0.6 }, flip: true, delay: ms(32) * i,
        live: canPlay && ok, dim: canPlay && !ok && options.dimIllegal === true, label: t(ok ? 'arcade.kit.card' : 'arcade.batak.notNow', { card: cardName(t, c) }),
      });
    });
  }

  const pause = v.phase === 'break' && !busy;
  const ending = (v.phase === 'break' || over) && !busy && v.result !== null;
  const win = v.points.indexOf(Math.max(...v.points));
  const sideName = (i: number) => v.sides[i]!.map((p) => name(p)).join(' + ');
  const title = over ? t('games.results.won', { name: sideName(win) }) : pause ? t('arcade.batak.handOver', { hand: v.hand, rounds: v.rounds }) : v.phase === 'bid' ? (v.turn === me ? t('arcade.batak.yourBid') : t('arcade.batak.bidding', { name: name(v.turn) }))
    : v.phase === 'trump' ? (v.turn === me ? t('arcade.batak.chooseTrump') : t('arcade.batak.choosing', { name: name(v.turn) })) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over ? null : pause ? (v.result!.made ? t('arcade.batak.madeLine', { name: name(v.result!.by), bid: v.result!.bid }) : t('arcade.batak.sunkLine', { name: name(v.result!.by), bid: v.result!.bid }))
    : options.hints && canPlay ? t(hand.raised !== null ? 'arcade.kit.againHint' : v.trick.length === 0 ? 'arcade.batak.leadHint' : 'arcade.batak.followHint') : t('arcade.batak.handOf', { hand: v.hand, rounds: v.rounds });
  const seatLine = (id: string) => {
    if (v.phase === 'bid' || (busy && table.trump === null && Object.keys(table.bids).length > 0)) { const b = table.bids[id]; return b === undefined ? t('arcade.batak.points', { points: v.points[sideOf(v, id)]! }) : b === 0 ? t('arcade.batak.pass') : t('arcade.batak.bidOf', { bid: b }); }
    return v.high?.by === id ? t('arcade.batak.goal', { tricks: v.sides[sideOf(v, id)]!.reduce((a, p) => a + (table.tricks[p] ?? 0), 0), bid: v.high.value }) : t('arcade.batak.points', { points: v.points[sideOf(v, id)]! });
  };
  const bidding = myTurn && v.phase === 'bid';
  const choosing = myTurn && v.phase === 'trump';
  const panelTop = h * 0.31;

  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={<TimeRing deadline={session.deadline} offset={offset} total={v.phase === 'break' ? BREAK_MS / 1000 : v.seconds} />} />
      <View style={styles.table} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {w > 0 ? <Club w={w} h={h} felt={String(options.felt)} trump={table.trump} lamps={options.lamps === true} /> : null}
        {w > 0 ? others.map((id, i) => (
          <Chair
            key={id} flip={places[i]!.x > w * 0.6} x={places[i]!.x} y={places[i]!.y} wide={100} person={session.players.find((p) => p.id === id)} name={name(id)} line={seatLine(id)} active={v.turn === id && !busy && !over && v.phase !== 'break'} out={v.gone.includes(id)}
            cards={waitingDeal ? 0 : (v.counts[id] ?? 0)} back={back} motion={motion} badge={v.phase === 'play' || (table.tricks[id] ?? 0) > 0 ? String(table.tricks[id] ?? 0) : undefined}
            mark={now?.kind === 'bid' && now.by === id ? <Pop k={now.seq} still={!motion}><View style={styles.bubble}><Text variant="captionStrong" style={{ color: colors.onPrimary }}>{now.value ? t('arcade.batak.bidOf', { bid: now.value }) : t('arcade.batak.pass')}</Text></View></Pop> : undefined}
          />
        )) : null}
        <View style={{ position: 'absolute', left: 0, right: 0, top: h - ch * (rows ? 1.58 : 1) - 52 }} pointerEvents="none">
          <View style={styles.status}>
            <Text variant="captionStrong">{`${seated ? t('games.results.you') : name(meId)} · ${seatLine(meId)}`}</Text>
            {v.phase !== 'bid' ? <Text variant="captionStrong" style={{ color: colors.primaryInk }}>{t('arcade.batak.tricks', { count: table.tricks[meId] ?? 0 })}</Text> : null}
            {table.trump !== null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFDF6', borderRadius: 99, paddingHorizontal: 7, paddingVertical: 3 }}><SuitMark suit={table.trump} size={16} color={suitInk(table.trump, 'classic', four)} /></View> : null}
          </View>
        </View>
        {w > 0 ? <CardLayer sprites={sprites} width={cw} ms={FLY} style={style} four={four} back={back} onPlay={(c, thrown) => { const r = hand.play(c, thrown); if (r === 'played') { audio.play('card', { rate: 0.96 + Math.random() * 0.1 }); feel('pick'); } else if (r === 'raised') { audio.play('tap', { volume: 0.5 }); feel('tap'); } }} /> : null}
        {bidding ? (
          <Pop k={`b${v.seq}`} still={!motion} style={[styles.panel, { top: panelTop }]}>
            <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{v.high ? t('arcade.batak.highest', { name: name(v.high.by), bid: v.high.value }) : t('arcade.batak.bidAsk')}</Text>
            <View style={styles.grid}>
              {Array.from({ length: TRICKS - v.least + 1 }, (_, i) => v.least + i).map((b) => (
                <Pressable key={b} accessibilityRole="button" accessibilityLabel={t('arcade.batak.bidOf', { bid: b })} onPress={() => { feel('pick'); void send({ type: 'bid', value: b }); }} style={({ pressed }) => [styles.bid, pressed ? { backgroundColor: colors.primary } : null]}>
                  <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{b}</Text>
                </Pressable>
              ))}
            </View>
            <Button fullWidth variant="secondary" label={t('arcade.batak.pass')} onPress={() => void send({ type: 'bid', value: 0 })} />
          </Pop>
        ) : null}
        {choosing ? (
          <Pop k={`t${v.seq}`} still={!motion} style={[styles.panel, { top: panelTop }]}>
            <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('arcade.batak.trumpAsk')}</Text>
            <View style={styles.grid}>
              {[0, 1, 2, 3].map((s) => (
                <Pressable key={s} accessibilityRole="button" accessibilityLabel={t(`arcade.kit.suit${s as 0}`)} onPress={() => { feel('pick'); void send({ type: 'trump', suit: s }); }} style={({ pressed }) => [styles.suit, { opacity: pressed ? 0.7 : 1 }]}>
                  <SuitMark suit={s} size={34} color={suitInk(s, 'classic', four)} />
                  <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '700', color: '#3A3226' }}>{t(`arcade.kit.suit${s as 0}`)}</Text>
                </Pressable>
              ))}
            </View>
          </Pop>
        ) : null}
        {peek && v.last.length > 0 ? (
          <View style={[styles.panel, { top: panelTop }]} pointerEvents="none">
            <Text variant="captionStrong">{t('arcade.batak.lastTrick')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>{v.last.map((x) => <View key={x.card} style={{ alignItems: 'center', gap: 4, width: 66 }}><CardFace card={x.card} width={56} style={style} four={four} /><Text variant="caption" numberOfLines={1}>{name(x.by)}</Text></View>)}</View>
          </View>
        ) : null}
        {call && !ending ? (
          <View style={styles.call} pointerEvents="none">
            {call.big ? <Burst k={call.k} still={!motion} items={Array.from({ length: 12 }, (_, i) => <SuitMark key={i} suit={i % 4} size={26} color={i % 2 ? colors.primary : '#FFFFFF'} />)} /> : null}
            <Pop k={call.k} hold={900} still={!motion}>
              <View style={styles.callBox}>
                {call.suit !== undefined ? <SuitMark suit={call.suit} size={52} color={suitInk(call.suit, 'night', true)} /> : null}
                <Text variant="title" style={{ textAlign: 'center' }}>{call.text}</Text>
                {call.sub ? <Text variant="captionStrong" tone="secondary">{call.sub}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
        {ending ? (
          <Pop k={v.hand} still={!motion} style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.line}>
                <Text variant="heading" style={styles.name}>{t('arcade.batak.score')}</Text>
                {v.sides.map((_, i) => <Text key={i} variant="captionStrong" numberOfLines={2} style={styles.cell}>{sideName(i)}</Text>)}
              </View>
              <View style={styles.line}>
                <Text variant="caption" tone="secondary" style={styles.name}>{t('arcade.batak.tricksTaken')}</Text>
                {v.result!.tricks.map((x, i) => <Text key={i} variant="body" style={styles.cell}>{x}</Text>)}
              </View>
              {v.history.map((r, k) => (
                <View key={k} style={styles.line}>
                  <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.name}>{t('arcade.batak.historyRow', { hand: k + 1, bid: r.bid })}</Text>
                  {r.gains.map((x, i) => <Text key={i} variant="body" style={[styles.cell, { color: x < 0 ? colors.danger : colors.text, fontWeight: v.sides[i]!.includes(r.by) ? '800' : '400' }]}>{signed(x)}</Text>)}
                </View>
              ))}
              <View style={[styles.line, { borderBottomWidth: 0, minHeight: 48 }]}>
                <Text variant="heading" style={styles.name}>{t('arcade.batak.total')}</Text>
                {v.points.map((x, i) => <Text key={i} variant="heading" style={[styles.cell, { fontSize: 24, lineHeight: 32, color: i === win ? colors.primaryInk : colors.text }]}>{x < 0 ? signed(x) : x}</Text>)}
              </View>
            </ScrollView>
          </Pop>
        ) : null}
      </View>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 10 }]}>
        <StageNotice error={error} connection={connection} watching={!playing && !over} />
        {pause && playing && seated ? <Button fullWidth disabled={v.ready.includes(me!)} label={v.ready.includes(me!) ? t('arcade.kit.waitingOthers') : t('arcade.batak.nextHand')} onPress={() => void send({ type: 'next' })} />
          : v.phase === 'play' && v.last.length > 0 ? <Button compact variant="ghost" icon={peek ? 'eye-off' : 'eye'} label={t('arcade.batak.lastTrick')} onPress={() => setPeek((x) => !x)} /> : null}
      </View>
      {kit.sheet}
    </View>
  );
}
