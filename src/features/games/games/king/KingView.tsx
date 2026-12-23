import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Sheet, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { cardName } from '../../kit/cards/cardName';
import { sortHand } from '../../kit/cards/cards';
import { useLater, useThrown } from '../../kit/cards/useThrown';
import { CardStage, type Anchor, type CardStageHandle, type Geo } from '../../kit/cards3d/CardStage';
import { ChairTag } from '../../kit/cards3d/ChairTag';
import { handHigh, handSpots, type Card3 } from '../../kit/cards3d/places';
import { PlayerPlate } from '../../kit/HudStage';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { RoundCard } from '../../kit/RoundCard';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { BREAK_MS, isCpu, type KingEvent, type View as Match } from './engine/engine';
import { PENALTIES, RIFKI, WORTH, isTrump, leading, type Contract } from './engine/rules';
import { kingKit } from './kit';
import { ContractMark, inkOf } from './view/ContractMark';
import { ANCHORS, CENTRE, CORNERS, RACKS, TARGET, rackOf, trickSpot, wonPile, wonSpot } from './view/layout';
import { apply, fromView, type Shown } from './view/shown';

const createStyles = (t: Theme) => ({
  under: { paddingTop: 4 },
  row: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 12, paddingBottom: 4, justifyContent: 'center' as const, alignItems: 'center' as const, minHeight: 52 },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, minHeight: 44, paddingLeft: 5, paddingRight: 14, borderRadius: 24, borderWidth: 1.5, backgroundColor: withAlpha(t.colors.surface, 0.92), flexShrink: 1 },
  panel: { width: '100%' as const, maxWidth: 440, alignSelf: 'center' as const, gap: 10, padding: 12, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.99) },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 },
  cell: { flexBasis: '31%' as const, flexGrow: 1, alignItems: 'center' as const, gap: 2, paddingVertical: 7, paddingHorizontal: 3, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surfaceRaised },
  suit: { flexBasis: '22%' as const },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '31%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 26, paddingVertical: 14, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.background, 0.94), alignItems: 'center' as const, gap: 5 },
  float: { paddingHorizontal: 12, paddingVertical: 3, borderRadius: 99, borderWidth: 1.5, backgroundColor: withAlpha(t.colors.background, 0.92) },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 34, gap: 4, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  first: { flex: 1.5, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  num: { flex: 1, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
});
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const FRAME = { corners: CORNERS, target: TARGET };

export function KingView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(kingKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.seats.includes(me);
  const meId = seated ? me! : v.seats[0]!;
  const at = v.seats.indexOf(meId);
  const name = (id: string) => (id === me ? t('games.results.you') : isCpu(id) ? t('arcade.king.butler', { n: Number(id.slice(4)) }) : personName(session.players.find((p) => p.id === id)));

  const stage = useRef<CardStageHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(() => fromView(v));
  const [gone, setGone] = useState<{ cards: number[]; by: string } | null>(null);
  const [call, setCall] = useState<{ k: number; text: string; sub?: string; contract?: Contract; hold: number } | null>(null);
  const [float, setFloat] = useState<{ k: number; by: string; points: number } | null>(null);
  const [table, setTable] = useState(false);
  const later = useLater();
  const contractName = (c: Contract) => (isTrump(c) ? t('arcade.king.trumpOf', { suit: t(`arcade.kit.suit${c}`) }) : t(`arcade.king.c_${c}`));

  const FLY = ms(330);
  const HOLD = ms(700);
  const length = (e: KingEvent): number => (e.kind === 'deal' ? ms(1500) + 250 : e.kind === 'choose' ? 1500 : e.kind === 'card' ? FLY + 60 : e.kind === 'trick' ? HOLD + FLY : 500);
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    if (e.kind === 'trick') {
      const points = e.points ?? 0;
      const rifki = shown.trick.some((x) => x.card === RIFKI) && shown.contract === 'king';
      later(() => {
        setShown((s) => { setGone({ cards: s.trick.map((x) => x.card), by: e.by }); return apply(s, e); });
        audio.play('trick', { volume: 0.7 });
        if (points !== 0) setFloat({ k: e.seq, by: e.by, points });
        later(() => setGone(null), FLY + 40);
        if (points < 0 && e.by === me) feel('heavy'); else if (e.by === me) feel('hit');
      }, HOLD);
      if (rifki) {
        stage.current?.burst(CENTRE[0], CENTRE[1], '#FF4A3A', true);
        audio.play('hit');
        feel('heavy');
        setCall({ k: e.seq, text: t('arcade.king.rifki'), sub: `${name(e.by)}  ${signed(points)}`, contract: 'king', hold: 1300 });
      } else if (points < -99) stage.current?.burst(CENTRE[0], CENTRE[1], '#FF8A5A');
      return;
    }
    setShown((s) => apply(s, e));
    if (e.kind === 'deal') { setGone(null); setFloat(null); audio.play('shuffle', { volume: 0.7 }); } else if (e.kind === 'choose') {
      setCall({ k: e.seq, text: contractName(e.contract!), sub: `${name(e.by)} · ${costLine(e.contract!)}`, contract: e.contract, hold: 1250 });
      audio.play(isTrump(e.contract!) ? 'trump' : 'choose');
      feel('good');
    } else if (e.kind === 'card') {
      if (hand.thrown !== e.card) audio.play('card', { rate: 0.94 + Math.random() * 0.12 });
      hand.clear();
    } else audio.play((v.history.at(-1)?.gains[at] ?? 0) >= 0 ? 'good' : 'bad', { volume: 0.8 });
  }, () => {});
  const busy = now !== null || coming.length > 0;
  useEffect(() => { if (!busy) setShown(fromView(v)); }, [busy, v]);
  const board = busy ? shown : fromView(v);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const myTurn = playing && seated && v.turn === me && !busy && !pending && (v.phase === 'choose' || v.phase === 'play');
  const canPlay = myTurn && v.phase === 'play';
  const hand = useThrown(canPlay, (card) => send({ type: 'card', card }), options.confirm);
  const dealt = !coming.some((e) => e.kind === 'deal' && e !== now);
  const late = useMemo(() => coming.filter((e) => e.kind === 'card' && e !== now), [coming, now]);
  const mine = useMemo(() => sortHand([...(dealt ? v.mine : []), ...late.filter((e) => e.by === meId).map((e) => e.card!)].filter((c) => c !== hand.thrown), typeof board.contract === 'number' ? board.contract : null), [dealt, v.mine, late, meId, hand.thrown, board.contract]);
  const counts = useMemo(() => [1, 2, 3].map((i) => { const id = v.seats[(at + i) % 4]!; return dealt ? (v.counts[id] ?? 0) + late.filter((e) => e.by === id).length : 0; }), [v, at, dealt, late]);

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

  const ended = over && !busy;
  const best = Math.max(...v.players.map((p) => v.points[p]!));
  const won = me !== null && v.points[me] === best;
  useEffect(() => {
    if (!ended) return;
    const id = setTimeout(() => { audio.play(won || !seated ? 'win' : 'lose'); feel(won ? 'good' : 'heavy'); if (won || !seated) stage.current?.finale(); }, 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended]);

  const rows = options.hand === 'rows' ? 2 : 1;
  const lit = options.hints ? leading(board.trick, board.contract ?? 'tricks')?.card ?? null : null;
  const trick = useMemo(() => (hand.thrown !== null && !board.trick.some((x) => x.card === hand.thrown) ? [...board.trick, { by: meId, card: hand.thrown }] : board.trick), [board.trick, hand.thrown, meId]);
  const legal = v.legal;
  const dim = options.dimIllegal === true;
  const { raised } = hand;
  const tricks = board.tricks;
  const cards = useCallback((g: Geo): Card3[] => {
    const deck = { place: 'table' as const, x: CENTRE[0], y: CENTRE[1], up: false, size: 1 };
    const spots = handSpots(mine.length, g.w, g.strip.top, g.strip.high, { rows });
    const taken = v.seats.map((id) => ({ chair: (v.seats.indexOf(id) - at + 4) % 4, n: tricks[id] ?? 0, id }));
    return [
      ...counts.flatMap((n, i) => rackOf(i + 1, n).map((c, k) => ({ ...c, from: { ...deck, h: 0.2 + k * 0.012 }, delay: ms(40) * (k * 4 + i) * 0.55, arc: 0.7 }))),
      ...taken.flatMap(({ chair, n, id }) => wonPile(chair, gone?.by === id ? n - 1 : n)),
      ...trick.map((x, n): Card3 => {
        const chair = (v.seats.indexOf(x.by) - at + 4) % 4;
        const from = chair === 0 ? { place: 'hand' as const, x: g.w / 2, y: g.strip.top + 60, up: true, size: 70 } : { place: 'table' as const, x: RACKS[chair - 1]!.at[0], y: RACKS[chair - 1]!.at[1], h: 0.8, yaw: RACKS[chair - 1]!.yaw, up: false, size: 1 };
        return { key: `c${x.card}`, card: x.card, ...trickSpot(chair, `c${x.card}`, n), from, land: true, arc: 0.45, glow: lit === x.card && trick.length > 1 ? '#FFC94A' : undefined };
      }),
      ...(gone?.cards ?? []).map((c, n): Card3 => { const chair = (v.seats.indexOf(gone!.by) - at + 4) % 4; return { key: `c${c}`, card: c, ...wonSpot(chair, (tricks[gone!.by] ?? 1) - 1), h: 0.03 * ((tricks[gone!.by] ?? 1) - 1) + n * 0.01, up: false, delay: n * 25, arc: 0.4 }; }),
      ...mine.map((c, i): Card3 => {
        const s = spots[i]!;
        const ok = !canPlay || legal.includes(c);
        return { key: `c${c}`, card: c, place: 'hand', x: s.x, y: s.y - (raised === c ? 22 : canPlay && ok && dim ? 5 : 0), h: i, yaw: s.lean, up: true, size: s.w, from: { ...deck, h: 0.3 + i * 0.012 }, delay: ms(40) * (i * 4 + 3) * 0.55, arc: 0.3, live: canPlay && ok, dim: canPlay && !ok && dim };
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ms` changes only with the speed
  }, [mine, counts, tricks, gone, trick, lit, canPlay, legal, raised, dim, rows, v.seats, at]);

  const play = (key: string, sure: boolean) => {
    const card = Number(key.slice(1));
    const r = hand.play(card, sure);
    if (r === 'played') { audio.play('card', { rate: 0.96 + Math.random() * 0.1 }); feel('tap'); } else if (r === 'raised') { audio.play('tap', { volume: 0.6 }); feel('pick'); }
  };

  const costLine = (c: Contract) => t(isTrump(c) || c === 'tricks' ? 'arcade.king.perTrick' : c === 'king' ? 'arcade.king.once' : c === 'last' ? 'arcade.king.perLast' : 'arcade.king.perCard', { points: signed(isTrump(c) ? WORTH.trump : WORTH[c]) });
  const pause = v.phase === 'break' && !busy;
  const choosing = myTurn && v.phase === 'choose';
  const winners = v.players.filter((p) => v.points[p] === best);
  const title = over && !busy ? (winners.length > 1 ? t('games.results.draw') : t('games.results.won', { name: name(winners[0]!) })) : pause ? t('arcade.king.handOver', { hand: v.hand, hands: v.hands })
    : v.phase === 'choose' ? (v.turn === me ? t('arcade.king.yourChoice') : t('arcade.king.choosing', { name: name(v.turn) })) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over && !busy ? t('arcade.king.end') : canPlay && options.hints ? t(raised !== null ? 'arcade.kit.againHint' : v.trick.length === 0 ? (isTrump(v.contract!) ? 'arcade.king.leadTrump' : 'arcade.king.leadPenalty') : 'arcade.king.follow') : t('arcade.king.handOf', { hand: v.hand, hands: v.hands });
  const clock = { deadline: session.deadline, offset, total: v.seconds };
  const gainOf = (id: string) => board.gains[id] ?? 0;
  const chairs: Record<string, Anchor> = Object.fromEntries([1, 2, 3].map((i) => {
    const id = v.seats[(at + i) % 4]!;
    return [String(i - 1), {
      at: ANCHORS[String(i - 1)]!, side: i === 2 ? 'over' as const : 'under' as const, wide: i === 2 ? 132 : 112,
      node: (
        <ChairTag
          person={session.players.find((p) => p.id === id)} name={name(id)} line={`${signed(v.points[id]! + (v.phase === 'break' || over ? 0 : gainOf(id)))}`} active={v.turn === id && !busy && !over && v.phase !== 'break'} out={v.gone.includes(id)}
          badge={String(tricks[id] ?? 0)} clock={clock} mark={float?.by === id ? <Pop k={float.k} hold={1100} still={!motion}><View style={[styles.float, { borderColor: float.points < 0 ? colors.danger : colors.success }]}><Text variant="bodyStrong" style={{ color: float.points < 0 ? colors.danger : colors.success }}>{signed(float.points)}</Text></View></Pop> : undefined}
        />
      ),
    }];
  }));
  const history = (
    <View>
      <View style={styles.line}>
        <View style={styles.first}><Text variant="captionStrong" tone="secondary">{t('arcade.king.contract')}</Text></View>
        {v.seats.map((id) => <Text key={id} variant="captionStrong" numberOfLines={1} style={styles.num}>{name(id)}</Text>)}
      </View>
      {v.history.map((h, i) => (
        <View key={i} style={styles.line}>
          <View style={styles.first}><ContractMark contract={h.contract} size={24} /><Text variant="caption" numberOfLines={1} style={{ flex: 1 }}>{contractName(h.contract)}</Text></View>
          {h.gains.map((x, k) => <Text key={k} variant="body" style={[styles.num, { fontSize: 14, color: x < 0 ? colors.danger : x > 0 ? colors.success : colors.textMuted, textDecorationLine: v.seats[k] === h.by ? 'underline' : 'none' }]}>{signed(x)}</Text>)}
        </View>
      ))}
      <View style={[styles.line, { borderBottomWidth: 0, minHeight: 42 }]}>
        <View style={styles.first}><Text variant="bodyStrong">{t('arcade.king.total')}</Text></View>
        {v.seats.map((id) => <Text key={id} variant="bodyStrong" style={[styles.num, { color: v.points[id] === best ? colors.primaryInk : colors.text }]}>{signed(v.points[id]!)}</Text>)}
      </View>
    </View>
  );
  const contract = board.contract;
  const left = (c: Contract) => (isTrump(c) || v.plan === 2 ? 0 : 2 - v.history.filter((h) => h.contract === c).length);

  return (
    <>
      <CardStage
        ref={stage} options={options} style={{ room: String(options.room), table: String(options.table), face: String(options.face), back: String(options.back) }} view={String(options.view)} motion={motion} time={FLY / 1000}
        label={t('arcade.king.boardLabel')} frame={FRAME} cards={cards} hand={handHigh(rows, false)} handLabel={t('arcade.king.myCards', { list: mine.map((c) => cardName(t, c)).join(', ') })} chairs={chairs} shade={insets.bottom + 84}
        onTap={(key) => play(key, false)} onDrop={(key, p) => { if (p.out) play(key, true); }} onLand={(s) => { audio.play('card', { volume: 0.25 + s * 0.3, rate: 0.8 }); }}
        top={(
          <View pointerEvents="box-none" style={{ gap: 6 }}>
            <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} />
            <StageNotice error={error} connection={connection} watching={!playing && !over} />
          </View>
        )}
        over={(
          <View pointerEvents="box-none" style={styles.row}>
            {contract !== null && !pause ? (
              <View style={[styles.chip, { borderColor: inkOf(contract) }]} accessible>
                <ContractMark contract={contract} size={34} />
                <View style={{ flexShrink: 1 }}>
                  <Text variant="captionStrong" numberOfLines={1}>{contractName(contract)}</Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{costLine(contract)}</Text>
                </View>
              </View>
            ) : null}
            {v.history.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.king.scores')} onPress={() => { audio.play('tap'); setTable(true); }} style={({ pressed }) => [styles.chip, { borderColor: withAlpha(colors.text, 0.2), paddingLeft: 12, opacity: pressed ? 0.7 : 1 }]}>
                <Icon name="list" size={18} color={colors.text} />
                <Text variant="captionStrong">{t('arcade.king.scores')}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        under={(
          <View pointerEvents="box-none" style={[styles.under, { paddingBottom: insets.bottom + 8 }]}>
            <PlayerPlate
              id={meId} person={session.players.find((p) => p.id === meId)} name={name(meId)} active={v.turn === meId && !busy && !over && v.phase !== 'break'} deadline={session.deadline} offset={offset} total={v.seconds}
              score={signed(v.points[meId]! + (v.phase === 'break' || over ? 0 : gainOf(meId)))} line={t('arcade.king.thisHand', { count: tricks[meId] ?? 0, points: signed(gainOf(meId)) })}
            />
          </View>
        )}
        card={choosing ? (
          <Pop k={`c${v.hand}`} still={!motion}>
            <View style={styles.panel}>
              <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('arcade.king.pick')}</Text>
              <View style={styles.grid}>
                {PENALTIES.map((c) => {
                  const ok = v.open.includes(c);
                  return (
                    <Pressable key={c} disabled={!ok} accessibilityRole="button" accessibilityLabel={`${contractName(c)}, ${costLine(c)}`} accessibilityState={{ disabled: !ok }} onPress={() => { audio.play('tap'); void send({ type: 'choose', contract: c }); }} style={({ pressed }) => [styles.cell, { opacity: ok ? (pressed ? 0.7 : 1) : 0.4, borderColor: ok ? withAlpha(inkOf(c), 0.7) : colors.border }]}>
                      <ContractMark contract={c} size={38} off={!ok} />
                      <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit>{contractName(c)}</Text>
                      <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{costLine(c)}{left(c) > 0 && ok ? ` · ${left(c)}×` : ''}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.grid}>
                {([0, 1, 2, 3] as const).map((c) => {
                  const ok = v.open.includes(c);
                  return (
                    <Pressable key={c} disabled={!ok} accessibilityRole="button" accessibilityLabel={contractName(c)} accessibilityState={{ disabled: !ok }} onPress={() => { audio.play('tap'); void send({ type: 'choose', contract: c }); }} style={({ pressed }) => [styles.cell, styles.suit, { opacity: ok ? (pressed ? 0.7 : 1) : 0.4 }]}>
                      <ContractMark contract={c} size={36} off={!ok} />
                      <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{t('arcade.king.trump')}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Pop>
        ) : pause ? (
          <RoundCard
            title={t('arcade.king.handOver', { hand: v.hand, hands: v.hands })} line={v.history.length > 0 ? contractName(v.history.at(-1)!.contract) : undefined} still={!motion} deadline={session.deadline} offset={offset} total={BREAK_MS / 1000}
            rows={[...v.seats].sort((a, b) => v.points[b]! - v.points[a]!).map((id) => ({ key: id, name: name(id), note: signed(v.gains[id] ?? 0), value: signed(v.points[id]!), best: v.points[id] === best }))}
            ready={v.ready.includes(me ?? '')} waiting={!playing || !seated} onNext={() => void send({ type: 'next' })}
          />
        ) : undefined}
      >
        {call && v.phase !== 'break' ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={call.hold} still={!motion}>
              <View style={[styles.callBox, call.contract !== undefined ? { borderColor: inkOf(call.contract) } : null]}>
                {call.contract !== undefined ? <ContractMark contract={call.contract} size={62} /> : null}
                <Text variant="heading" style={{ textAlign: 'center' }}>{call.text}</Text>
                {call.sub ? <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{call.sub}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
      </CardStage>
      <Sheet visible={table} onClose={() => setTable(false)} title={t('arcade.king.scores')}>
        <ScrollView style={{ maxHeight: 460 }}>{history}</ScrollView>
      </Sheet>
      {kit.sheet}
    </>
  );
}
