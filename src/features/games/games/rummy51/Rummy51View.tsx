import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { cardName } from '../../kit/cards/cardName';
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

import { BREAK_MS, OPEN, type RummyEvent, type View as Match } from './engine/engine';
import { arrange, extend, faceOf, isJoker, pointsOf, solve, swapJoker } from './engine/melds';
import { rummy51Kit } from './kit';
import { GLOWS } from './skins';
import { arrangeHand, keepOrder, moveTo } from './view/hand';
import { CORNERS, STOCK, TARGET, THROWN, groupAt, inGroup, overThrown, placeGroups, rackOf, seatSpot, seatsOf, stockSpot, thrownSpot } from './view/layout';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 12, paddingBottom: 6, justifyContent: 'center' as const, alignItems: 'center' as const, minHeight: 52 },
  sum: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 99, borderWidth: 1.5, backgroundColor: withAlpha(t.colors.background, 0.9) },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '14%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 26, paddingVertical: 12, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.background, 0.94), alignItems: 'center' as const, gap: 2 },
});
const FRAME = { corners: CORNERS, target: TARGET };
const SHOW = 5;

export function Rummy51View({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(rummy51Kit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.seats.includes(me);
  const meId = seated ? me! : v.seats[0]!;
  const at = v.seats.indexOf(meId);
  const count = v.seats.length;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const outText = (id: string) => (id === me ? t('arcade.rummy51.youOut') : t('arcade.rummy51.out', { name: name(id) }));

  const stage = useRef<CardStageHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<readonly number[]>(() => arrangeHand(v.mine));
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [staged, setStaged] = useState<readonly (readonly number[])[]>([]);
  const [sent, setSent] = useState<readonly number[]>([]);
  const [carry, setCarry] = useState<{ card: number; index: number } | null>(null);
  const [call, setCall] = useState<{ k: number; text: string; sub?: string } | null>(null);

  const FLY = ms(360);
  const length = (e: RummyEvent): number => (e.kind === 'deal' ? ms(1500) + 300 : e.kind === 'round' ? 900 : e.kind === 'open' ? 700 : 260);
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    const mine = e.by === me;
    if (e.kind === 'deal') { audio.play('shuffle', { volume: 0.7 }); setCall(null); } else if (e.kind === 'draw') audio.play('draw', { volume: 0.6 });
    else if (e.kind === 'take') { audio.play('take'); if (!mine) feel('tap'); } else if (e.kind === 'open') {
      setCall({ k: e.seq, text: mine ? t('arcade.rummy51.youOpen') : t('arcade.rummy51.opened', { name: name(e.by) }), sub: t('arcade.rummy51.points', { count: e.points ?? 0 }) });
      audio.play('open');
      feel(mine ? 'good' : 'hit');
      stage.current?.burst(0, -0.9, '#FFC94A', true);
    } else if (e.kind === 'meld') { audio.play('meld'); feel('hit'); } else if (e.kind === 'add') audio.play('card'); else if (e.kind === 'swap') { audio.play('swap'); setCall({ k: e.seq, text: mine ? t('arcade.rummy51.youJoker') : t('arcade.rummy51.jokerTaken', { name: name(e.by) }) }); } else if (e.kind === 'throw') audio.play('card', { rate: 0.92 + Math.random() * 0.14 });
    else if (e.kind === 'back') audio.play('draw', { rate: 1.2 }); else if (e.kind === 'shuffle') audio.play('shuffle', { volume: 0.6 });
    else if (e.kind === 'round') { audio.play(mine ? 'good' : 'bad', { volume: 0.8 }); if (e.by) { setCall({ k: e.seq, text: outText(e.by) }); stage.current?.burst(THROWN[0], THROWN[1], '#6FE39A', true); } }
  }, () => {});
  const busy = now !== null || coming.length > 0;

  // The order of my cards is mine; a new round is sorted once.
  const round = useRef(v.round);
  useEffect(() => {
    if (round.current !== v.round) { round.current = v.round; setOrder(arrangeHand(v.mine)); setPicked([]); setStaged([]); setCarry(null); } else setOrder((o) => keepOrder(o, v.mine));
    setPicked((p) => p.filter((c) => v.mine.includes(c)));
    setStaged((s) => (s.every((g) => g.every((c) => v.mine.includes(c))) ? s : []));
    setSent([]);
  }, [v]);
  const hand = useMemo(() => keepOrder(order, v.mine).filter((c) => !sent.includes(c) && !staged.some((g) => g.includes(c))), [order, v.mine, sent, staged]);
  const preview = useMemo(() => (carry && hand.includes(carry.card) ? moveTo(hand, carry.card, carry.index) : hand), [carry, hand]);

  const send = async (action: { type: string; [key: string]: unknown }, hide: readonly number[] = []): Promise<boolean> => {
    setError(null);
    if (hide.length > 0) setSent(hide);
    const code = await act(action);
    if (code && code !== 'duplicate') { setSent([]); setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const dealing = now?.kind === 'deal' || coming.some((e) => e.kind === 'deal');
  const myTurn = playing && seated && v.turn === me && !pending && !dealing && (v.phase === 'draw' || v.phase === 'play');
  const drawing = myTurn && v.phase === 'draw';
  const working = myTurn && v.phase === 'play';
  const opened = v.opened.includes(meId);
  // Cards may be sorted and put together at any time, not only in my turn.
  const free = playing && seated && !over && v.phase !== 'break';

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || v.phase !== 'draw' || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.phase, v.seq, audio, feel]);

  const ended = over && !busy;
  const least = Math.min(...v.seats.map((p) => v.points[p]!));
  const won = me !== null && v.points[me] === least;
  useEffect(() => {
    if (!ended) return;
    const id = setTimeout(() => { audio.play(won || !seated ? 'win' : 'lose'); feel(won ? 'good' : 'heavy'); if (won || !seated) stage.current?.finale(); }, 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended]);

  // What can be laid: my own groups, the picked cards, and what the helper sees.
  const stagedSum = useMemo(() => staged.reduce((n, g) => { const m = arrange(g); return n + (m ? pointsOf(m) : 0); }, 0), [staged]);
  const group = useMemo(() => (picked.length >= 3 ? arrange(picked) : null), [picked]);
  const plan = useMemo(() => (options.helper && working && staged.length === 0 ? solve(v.mine, { goal: opened ? 'left' : 'points', must: v.taken }) : null), [options.helper, working, staged.length, v.mine, v.taken, opened]);
  const one = picked.length === 1 ? picked[0]! : null;
  const held = carry?.card ?? one;
  const targets = useMemo(() => new Set(working && opened && held !== null && v.mine.length > 1 ? v.melds.filter((m) => extend(m.meld, held) || swapJoker(m.meld, held)).map((m) => m.id) : []), [working, opened, held, v.melds, v.mine.length]);
  const spots = useMemo(() => placeGroups([...v.melds.map((m) => ({ id: m.id, cards: m.meld.cards })), ...staged.map((g, i) => ({ id: -1 - i, cards: arrange(g)?.cards ?? g }))]), [v.melds, staged]);
  const seats = useMemo(() => seatsOf(count - 1), [count]);

  const cards = useCallback((g: Geo): Card3[] => {
    const rows = preview.length > 8 ? 2 : 1;
    const places = handSpots(preview.length, g.w, g.strip.top, g.strip.high, { rows });
    const layers = Math.min(v.stock, 26);
    const deck = { ...stockSpot(layers), size: 1 };
    const seatOf = (id: string) => { const s = seats[(v.seats.indexOf(id) - at + count) % count - 1]; return s ? seatSpot(s) : { place: 'hand' as const, x: g.w / 2, y: g.strip.top + 60, up: true, size: 66 }; };
    const who = v.log.at(-1)?.by || v.turn;
    const top = v.thrown.slice(-SHOW);
    return [
      ...seats.flatMap((s, i) => { const id = v.seats[(at + i + 1) % count]!; return rackOf(`${v.round}r${i}`, s, v.counts[id] ?? 0).map((c, k) => ({ ...c, from: deck, delay: dealing ? ms(34) * (k * 3 + i) : 0, arc: 0.6 })); }),
      ...Array.from({ length: layers }, (_, i): Card3 => ({ key: `s${i}`, card: -1, ...stockSpot(i), bare: i > 0, live: drawing && i === layers - 1, glow: drawing && options.hints && i === layers - 1 ? '#FFFFFF' : undefined })),
      ...top.map((c, i): Card3 => {
        const last = i === top.length - 1;
        return { key: `c${c}`, card: faceOf(c), ...thrownSpot(c, i), from: seatOf(who), land: last, arc: 0.5, live: last && ((drawing && v.canTake) || (working && one !== null)), glow: last && drawing && v.canTake ? GLOWS.taken : undefined };
      }),
      ...spots.flatMap((s) => s.cards.map((c, i): Card3 => ({
        key: `c${c}`, card: faceOf(c), ...inGroup(s, i), from: seatOf(who), delay: i * 45, arc: 0.4, land: i === 0, live: s.id < 0 ? free : targets.has(s.id), glow: s.id < 0 ? GLOWS.staged : targets.has(s.id) ? GLOWS.target : undefined,
      }))),
      ...preview.map((c, i): Card3 => {
        const p = places[i]!;
        return { key: `c${c}`, card: faceOf(c), place: 'hand', x: p.x, y: p.y - (picked.includes(c) ? 17 : 0), h: i, yaw: p.lean, up: true, size: p.w, from: deck, delay: dealing ? ms(34) * i * 2 : 0, arc: 0.3, live: free, glow: v.taken === c ? GLOWS.taken : undefined };
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ms` changes only with the speed
  }, [preview, picked, spots, targets, seats, v, drawing, working, one, free, at, count, dealing, options.hints]);

  const cardOf = (key: string) => (key.startsWith('c') ? Number(key.slice(1)) : -1);
  const nudge = () => { audio.play('tap', { volume: 0.5 }); feel('pick'); };
  const toss = (card: number) => { setPicked([]); void send({ type: 'throw', card }, [card]); };
  const onMeld = (card: number, id: number) => {
    const m = v.melds.find((x) => x.id === id);
    if (!m) return;
    setPicked([]);
    void send({ type: extend(m.meld, card) ? 'add' : 'swap', card, meld: id }, [card]);
  };
  const tap = (key: string) => {
    if (key.startsWith('s')) { if (drawing) void send({ type: 'draw' }); return; }
    const c = cardOf(key);
    if (v.thrown.at(-1) === c) { if (drawing && v.canTake) void send({ type: 'take' }); else if (working && one !== null) toss(one); return; }
    const s = spots.find((x) => x.cards.includes(c));
    if (s) { if (s.id < 0) { nudge(); setStaged((all) => all.filter((_, i) => i !== -1 - s.id)); } else if (one !== null) onMeld(one, s.id); return; }
    nudge();
    setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  };
  const near = (x: number, y: number, g: Geo): number => {
    const places = handSpots(hand.length, g.w, g.strip.top, g.strip.high, { rows: hand.length > 8 ? 2 : 1 });
    let [best, dist] = [0, Infinity];
    places.forEach((p, i) => { const d = (p.x - x) ** 2 + ((p.y - y) * 1.6) ** 2; if (d < dist) [best, dist] = [i, d]; });
    return best;
  };
  const move = (key: string, x: number, y: number, g: Geo) => {
    const card = cardOf(key);
    if (card < 0) return;
    const index = y > g.strip.top - 20 ? near(x, y, g) : hand.indexOf(card);
    setCarry((c) => (c && c.card === card && c.index === index ? c : { card, index }));
  };
  const drop = (key: string, p: { x: number; y: number; out: boolean; world: { x: number; z: number } | null }, g: Geo) => {
    const card = cardOf(key);
    setCarry(null);
    if (card < 0) return;
    if (p.y > g.strip.top - 20) {
      const moved = moveTo(hand, card, near(p.x, p.y, g));
      if (moved.some((c, i) => c !== hand[i])) { setOrder(moved); nudge(); }
      return;
    }
    if (!p.world) return;
    if (working && overThrown(p.world.x, p.world.z)) { toss(card); return; }
    const s = groupAt(spots, p.world.x, p.world.z);
    if (s && s.id >= 0 && working && targets.has(s.id)) { onMeld(card, s.id); return; }
    // Picked cards dropped on the free table are put together.
    const list = picked.includes(card) ? picked : [...picked, card];
    if (list.length >= 3 && arrange(list)) together(list);
  };
  const together = (list: readonly number[]) => {
    setPicked([]);
    if (opened && working) { void send({ type: 'meld', cards: [...list] }, list); return; }
    if (opened) return;
    nudge();
    setStaged((s) => [...s, list]);
  };
  const open = async (groups: readonly (readonly number[])[]) => {
    setPicked([]);
    if (await send({ type: 'open', groups: groups.map((g) => [...g]) })) setStaged([]);
  };
  const sort = () => { nudge(); setOrder(arrangeHand(hand)); };
  // A drawn card finds its place by itself when the player likes it so.
  const drawn = useRef(v.mine.length);
  useEffect(() => {
    if (options.autoSort && v.mine.length > drawn.current && v.taken === null && v.log.at(-1)?.kind === 'draw') setOrder((o) => arrangeHand(keepOrder(o, v.mine)));
    drawn.current = v.mine.length;
  }, [v, options.autoSort]);

  const pause = v.phase === 'break' && !busy;
  const winners = v.seats.filter((p) => v.points[p] === least);
  const title = ended ? (winners.length > 1 ? t('games.results.draw') : t('games.results.won', { name: name(winners[0]!) })) : pause ? t('arcade.rummy51.roundOver', { round: v.round }) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const hint = drawing ? (v.canTake ? 'arcade.rummy51.drawOrTake' : 'arcade.rummy51.draw1') : v.taken !== null ? 'arcade.rummy51.useIt' : !opened ? 'arcade.rummy51.need' : picked.length === 1 ? 'arcade.rummy51.where' : 'arcade.rummy51.throwHint';
  const line = ended ? t('arcade.rummy51.end') : myTurn && options.hints ? t(hint) : t('arcade.rummy51.roundOf', { round: v.round, rounds: v.rounds });
  const clock = { deadline: session.deadline, offset, total: v.seconds };
  const chairs: Record<string, Anchor> = Object.fromEntries(seats.map((s, i) => {
    const id = v.seats[(at + i + 1) % count]!;
    return [`s${i}`, { at: s.name, side: 'over' as const, wide: count > 3 ? 116 : 132, node: <ChairTag person={session.players.find((p) => p.id === id)} name={name(id)} line={t('arcade.rummy51.penalty', { count: v.points[id]! })} active={v.turn === id && !over && v.phase !== 'break'} out={v.gone.includes(id)} badge={String(v.counts[id] ?? 0)} ring={v.opened.includes(id) ? colors.success : undefined} clock={clock} /> }];
  }));
  if (!pause && !over) {
    chairs.stock = { at: { x: STOCK[0] - 0.75, y: 0, z: STOCK[1] - 0.1 }, side: 'under', wide: 60, plain: true, node: <View style={[styles.sum, { borderColor: withAlpha(colors.text, 0.2), paddingHorizontal: 8 }]} pointerEvents="none" accessible accessibilityLabel={t('arcade.rummy51.stock', { count: v.stock })}><Text variant="captionStrong">{v.stock}</Text></View> };
  }
  const ready = !opened && stagedSum >= OPEN;
  const auto = plan && plan.melds.length > 0 && (opened || plan.points >= OPEN) ? plan : null;

  return (
    <>
      <CardStage
        ref={stage} options={options} style={{ room: String(options.room), table: String(options.table), face: String(options.face), back: String(options.back) }} view={String(options.view)} motion={motion} time={FLY / 1000} most={210}
        label={t('arcade.rummy51.boardLabel')} frame={FRAME} cards={cards} hand={handHigh(2, false)} handLabel={t('arcade.rummy51.myCards', { list: hand.map((c) => (isJoker(c) ? t('arcade.rummy51.joker') : cardName(t, faceOf(c)))).join(', ') })} chairs={chairs} shade={insets.bottom + 84}
        onTap={tap} onCarry={move} onDrop={drop} onLand={(s) => audio.play('card', { volume: 0.15 + s * 0.2, rate: 0.82 })}
        onTable={(x, z) => { const s = groupAt(spots, x, z); if (s && s.id >= 0 && one !== null && targets.has(s.id)) onMeld(one, s.id); else if (working && one !== null && overThrown(x, z)) toss(one); else setPicked([]); }}
        top={(
          <View pointerEvents="box-none" style={{ gap: 6 }}>
            <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} />
            <StageNotice error={error} connection={connection} watching={!playing && !over} />
          </View>
        )}
        over={(
          <View pointerEvents="box-none" style={styles.row}>
            {!opened && staged.length > 0 ? <View style={[styles.sum, { borderColor: ready ? colors.success : colors.primary }]}><Text variant="bodyStrong" style={{ color: ready ? colors.success : colors.primaryInk }}>{t('arcade.rummy51.ofGoal', { points: stagedSum, goal: OPEN })}</Text></View> : null}
            {free && hand.length > 1 && !(working && picked.length > 0) ? <Button compact variant="inverse" label={t('arcade.rummy51.sort')} onPress={sort} /> : null}
            {drawing ? <Button compact flex label={t('arcade.rummy51.drawButton')} onPress={() => void send({ type: 'draw' })} /> : null}
            {drawing && v.canTake ? <Button compact flex variant="secondary" label={t('arcade.rummy51.takeButton')} onPress={() => void send({ type: 'take' })} /> : null}
            {working && v.taken !== null && picked.length === 0 && staged.length === 0 ? <Button compact variant="secondary" label={t('arcade.rummy51.backButton')} onPress={() => void send({ type: 'back' })} /> : null}
            {group && free && (!opened || working) ? <Button compact flex label={t(opened ? 'arcade.rummy51.layButton' : 'arcade.rummy51.groupButton', { points: pointsOf(group) })} onPress={() => together(picked)} /> : null}
            {working && one !== null && v.taken === null ? <Button compact flex label={t('arcade.rummy51.throwButton')} onPress={() => toss(one)} /> : null}
            {working && ready && picked.length === 0 ? <Button compact flex label={t('arcade.rummy51.openButton', { points: stagedSum })} onPress={() => void open(staged)} /> : null}
            {working && auto && picked.length === 0 && staged.length === 0 ? <Button compact flex label={opened ? t('arcade.rummy51.layButton', { points: pointsOf(auto.melds[0]!) }) : t('arcade.rummy51.openButton', { points: auto.points })} onPress={() => { if (opened) together(auto.melds[0]!.cards); else void open(auto.melds.map((m) => m.cards)); }} /> : null}
          </View>
        )}
        under={(
          <View pointerEvents="box-none" style={{ paddingTop: 4, paddingBottom: insets.bottom + 8 }}>
            <PlayerPlate id={meId} person={session.players.find((p) => p.id === meId)} name={name(meId)} active={v.turn === meId && !over && v.phase !== 'break'} deadline={session.deadline} offset={offset} total={v.seconds} score={String(v.points[meId]!)} line={t(opened ? 'arcade.rummy51.youOpened' : 'arcade.rummy51.notOpen', { goal: OPEN })} />
          </View>
        )}
        card={pause && v.result ? (
          <RoundCard
            title={v.result.by ? outText(v.result.by) : t('arcade.rummy51.nobody')} line={t('arcade.rummy51.costs')} still={!motion} deadline={session.deadline} offset={offset} total={BREAK_MS / 1000}
            rows={[...v.seats].sort((a, b) => v.points[a]! - v.points[b]!).map((id) => ({ key: id, name: name(id), note: `+${v.result!.costs[id] ?? 0}`, value: String(v.points[id]!), best: v.points[id] === least }))}
            ready={v.ready.includes(me ?? '')} waiting={!playing || !seated} onNext={() => void send({ type: 'next' })}
          />
        ) : undefined}
      >
        {call && !pause && !dealing ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={1200} still={!motion}>
              <View style={styles.callBox} accessibilityLiveRegion="polite">
                <Text variant="heading" style={{ textAlign: 'center' }}>{call.text}</Text>
                {call.sub ? <Text variant="bodyStrong" tone="accent" style={{ textAlign: 'center' }}>{call.sub}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
      </CardStage>
      {kit.sheet}
    </>
  );
}
