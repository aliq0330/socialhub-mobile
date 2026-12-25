import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { cardName } from '../../kit/cards/cardName';
import { rankOf, suitOf } from '../../kit/cards/cards';
import { useLater } from '../../kit/cards/useThrown';
import { CardStage, type Anchor, type CardStageHandle, type Geo } from '../../kit/cards3d/CardStage';
import { ChairTag } from '../../kit/cards3d/ChairTag';
import { handHigh, handSpots, type Card3 } from '../../kit/cards3d/places';
import { PlayerPlate } from '../../kit/HudStage';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { RoundCard } from '../../kit/RoundCard';
import { useHeld, useWide } from '../../kit/orientation';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { BREAK_MS, MOST, fits, isJoker, type BluffEvent, type View as Match } from './engine/engine';
import { bluffKit } from './kit';
import { VERDICT } from './skins';
import { CORNERS, PILE, TARGET, goneSpot, openSpot, pileSpot, rackOf, seatsOf } from './view/layout';
import { apply, fromView, taken, type Shown } from './view/shown';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 12, paddingBottom: 6, justifyContent: 'center' as const, alignItems: 'center' as const, minHeight: 52 },
  panel: { width: '100%' as const, maxWidth: 440, alignSelf: 'center' as const, gap: 10, padding: 14, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.99) },
  ranks: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6, justifyContent: 'center' as const },
  rank: { width: '12.6%' as const, minWidth: 40, height: 48, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: '#FFFDF6', borderWidth: 2.5, borderColor: 'transparent' },
  claim: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 99, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.22), backgroundColor: withAlpha(t.colors.background, 0.88) },
  say: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, backgroundColor: '#FFFDF6' },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '19%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 28, paddingVertical: 12, borderRadius: t.radius.xl, borderWidth: 2.5, backgroundColor: withAlpha(t.colors.background, 0.95), alignItems: 'center' as const, gap: 2 },
});
const SIGNS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const FRAME = { corners: CORNERS, target: TARGET };

export function BluffView({ session, me, playing, offset, act, pending, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWide(fitting);
  const kit = useMatchKit(bluffKit, { inline: wide });
  const held = useHeld('bluff', kit.options.hold, fitting);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.seats.includes(me);
  const meId = seated ? me! : v.seats[0]!;
  const at = v.seats.indexOf(meId);
  const count = v.seats.length;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const claim = (n: number, rank: number) => t('arcade.bluff.claim', { count: n, rank: t(`arcade.bluff.rank${rank as 0}`) });

  const stage = useRef<CardStageHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(() => fromView(v));
  const [mine, setMine] = useState<readonly number[]>(v.mine);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [gone, setGone] = useState<{ to: string | null; from: number; n: number } | null>(null);
  const [say, setSay] = useState<{ k: number; by: string; text: string } | null>(null);
  const [call, setCall] = useState<{ k: number; text: string; sub?: string; ink: string; hold: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const later = useLater();

  const FLY = ms(360);
  const [FLIP, TELL, GO] = [ms(850), ms(1250), ms(1250) + 1350];
  const length = (e: BluffEvent): number => (e.kind === 'deal' ? ms(1300) + 250 : e.kind === 'lay' ? FLY + 160 : e.kind === 'pass' ? 420 : e.kind === 'call' ? GO + FLY + 350 : e.kind === 'burn' ? FLY + 450 : 400);
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    if (e.kind === 'call') {
      setSay(null);
      setPicked([]);
      setCall({ k: e.seq, text: t('arcade.bluff.bluff'), sub: name(e.by), ink: VERDICT.lie, hold: FLIP - 200 });
      audio.play('call');
      feel('heavy');
      later(() => { setShown((s) => apply(s, e, v)); audio.play('card', { rate: 0.8 }); }, FLIP);
      later(() => {
        const ink = e.honest ? VERDICT.honest : VERDICT.lie;
        setCall({ k: e.seq + 0.5, text: e.honest ? t('arcade.bluff.true') : t('arcade.bluff.caught'), sub: t('arcade.bluff.takes', { name: name(e.to!), count: e.n! }), ink, hold: 1250 });
        stage.current?.burst(PILE[0], PILE[1], ink, true);
        audio.play(e.honest ? 'honest' : 'caught');
        feel(e.to === me ? 'bad' : 'good');
      }, TELL);
      later(() => {
        setShown((s) => { setGone({ to: e.to!, from: 0, n: s.pile }); return taken(s, e); });
        if (e.to === meId) setMine(v.mine);
        audio.play('take', { volume: 0.8 });
        later(() => setGone(null), FLY + 160);
      }, GO);
      return;
    }
    if (e.kind === 'lay') { setSay({ k: e.seq, by: e.by, text: claim(e.n!, e.rank!) }); audio.play('card', { rate: 0.92 + Math.random() * 0.14 }); if (v.phase === 'last' && coming.length < 2) audio.play('last'); }
    if (e.kind === 'pass') { setSay({ k: e.seq, by: e.by, text: t('arcade.bluff.passed') }); audio.play('pass', { volume: 0.6 }); }
    if (e.kind === 'burn') { setGone({ to: null, from: 0, n: shown.pile }); later(() => setGone(null), FLY + 160); setSay(null); audio.play('burn', { volume: 0.7 }); }
    if (e.kind === 'deal') { setMine(v.mine); setPicked([]); setGone(null); setSay(null); audio.play('shuffle', { volume: 0.7 }); }
    if (e.kind === 'round') audio.play(e.by === me ? 'good' : 'bad', { volume: 0.8 });
    setShown((s) => apply(s, e, v));
  }, () => {});
  const busy = now !== null || coming.length > 0;
  useEffect(() => { if (!busy) { setShown(fromView(v)); setMine(v.mine); } }, [busy, v]);
  const board = busy ? shown : fromView(v);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };

  // Everybody may call for a moment before the next cards are laid.
  const [free, setFree] = useState(true);
  useEffect(() => {
    const wait = v.guard + offset - Date.now();
    if (wait <= 0) { setFree(true); return; }
    setFree(false);
    const id = setTimeout(() => setFree(true), wait + 60);
    return () => clearTimeout(id);
  }, [v.guard, offset]);
  const calling = coming.some((e) => e.kind === 'call');
  const myTurn = playing && seated && v.can.lay && !busy;
  const canCall = playing && seated && v.can.call && !pending && !calling;
  const last = v.laid.at(-1) ?? null;

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.seq, audio, feel]);

  const ended = over && !busy;
  const best = Math.max(...v.seats.map((p) => v.points[p]!));
  const won = me !== null && v.points[me] === best;
  useEffect(() => {
    if (!ended) return;
    const id = setTimeout(() => { audio.play(won || !seated ? 'win' : 'lose'); feel(won ? 'good' : 'heavy'); if (won || !seated) stage.current?.finale(); }, 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended]);

  const bySuit = options.order === 'suit';
  const cardsOfMine = useMemo(() => {
    const key = (c: number) => (isJoker(c) ? 999 + c : bySuit ? suitOf(c) * 13 + rankOf(c) : rankOf(c) * 4 + suitOf(c));
    return [...mine].sort((a, b) => key(a) - key(b));
  }, [mine, bySuit]);
  const rows = wide ? (cardsOfMine.length <= 16 ? 1 : 2) : cardsOfMine.length <= 9 ? 1 : cardsOfMine.length <= 26 ? 2 : 3;
  const seats = useMemo(() => seatsOf(count - 1), [count]);
  const honest = options.hints && myTurn && v.rank !== null ? v.rank : null;
  const layer = board.last?.by;
  const cards = useCallback((g: Geo): Card3[] => {
    const deck = { place: 'table' as const, x: PILE[0], y: PILE[1], up: false, size: 1 };
    const seatOf = (id: string) => seats[(v.seats.indexOf(id) - at + count) % count - 1] ?? null;
    const below = { place: 'hand' as const, x: g.strip.left + g.strip.wide / 2, y: g.strip.top + 70, h: 0, up: true, size: 64 };
    const spots = handSpots(cardsOfMine.length, g.strip.wide, g.strip.top, g.strip.high, { rows });
    const first = board.pile - (board.open?.length ?? 0);
    const layFrom = layer === undefined || layer === meId ? below : { ...goneSpot(seatOf(layer), 0), size: 0.7 };
    return [
      ...seats.flatMap((s, i) => rackOf(i + 1, s, board.counts[v.seats[(at + i + 1) % count]!] ?? 0).map((c, k) => ({ ...c, key: `${board.round}${c.key}`, from: { ...deck, h: 0.2 + k * 0.012 }, delay: ms(34) * (k * 3 + i) * 0.5, arc: 0.7 }))),
      ...Array.from({ length: board.pile }, (_, i): Card3 => (board.open && i >= first
        ? { key: `p${i}`, card: Math.min(52, board.open[i - first]!), ...openSpot(i - first, board.open.length, first * 0.013), delay: (i - first) * 90, arc: 0.9 }
        : { key: `p${i}`, card: -1, ...pileSpot(i), from: layFrom, land: true, delay: 0, arc: 0.5 })),
      ...(gone && gone.to !== meId ? Array.from({ length: gone.n }, (_, i): Card3 => ({ key: `p${i}`, card: -1, ...goneSpot(gone.to === null ? null : seatOf(gone.to), i), delay: Math.min(140, i * 8), arc: 0.6 })) : []),
      ...cardsOfMine.map((c, i): Card3 => {
        const s = spots[i]!;
        const on = picked.includes(c);
        return {
          key: `${board.round}c${c}`, card: Math.min(52, c), place: 'hand', x: g.strip.left + s.x, y: s.y - (on ? 20 : honest !== null && fits(c, honest) ? 7 : 0), h: i, yaw: s.lean, up: true, size: s.w,
          from: { ...deck, h: 0.3 + i * 0.012 }, delay: ms(34) * Math.min(i, 14) * 1.5, arc: 0.3, live: seated && playing && !over,
        };
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ms` changes only with the speed
  }, [seats, board.pile, board.open, board.counts, board.round, layer, gone, cardsOfMine, picked, honest, rows, v.seats, at, count, meId, seated, playing, over]);

  const cardOf = (key: string) => Number(key.slice(key.indexOf('c') + 1));
  const pick = (c: number) => {
    setPicked((p) => {
      if (p.includes(c)) return p.filter((x) => x !== c);
      if (p.length >= MOST) { audio.play('bad', { volume: 0.4 }); return p; }
      return [...p, c];
    });
    audio.play('tap', { volume: 0.5 });
    feel('pick');
  };
  const lay = (list: readonly number[], rank: number | null) => {
    if (!myTurn || !free || pending || list.length === 0) return;
    if (rank === null) { setAsking(true); return; }
    setAsking(false);
    setPicked([]);
    setMine((m) => m.filter((c) => !list.includes(c)));
    feel('hit');
    void send({ type: 'lay', cards: [...list], rank }).then((ok) => { if (!ok) setMine(v.mine); });
  };
  const doCall = () => { if (canCall) { setPicked([]); void send({ type: 'call' }); } };
  const drop = (key: string, out: boolean) => {
    const c = cardOf(key);
    if (!out) return;
    const list = picked.includes(c) ? picked : picked.length < MOST ? [...picked, c] : picked;
    if (myTurn && free) { setPicked(list); lay(list, v.rank); } else if (!picked.includes(c)) pick(c);
  };
  useEffect(() => { if (!myTurn) setAsking(false); }, [myTurn]);

  const lastCards = v.phase === 'last' && last !== null && !calling && !coming.some((e) => e.kind === 'lay' && e !== now);
  const mustAnswer = lastCards && playing && seated && last!.by !== me && !v.trust.includes(me ?? '');
  const pause = v.phase === 'break' && !busy;
  const winners = v.seats.filter((p) => v.points[p] === best);
  const title = ended ? (winners.length > 1 ? t('games.results.draw') : t('games.results.won', { name: name(winners[0]!) })) : pause ? t('arcade.bluff.roundOver', { round: v.round })
    : lastCards ? t('arcade.bluff.lastCards', { name: name(last!.by) }) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = ended ? t('arcade.bluff.end') : myTurn && options.hints ? t(v.rank === null ? 'arcade.bluff.beginHint' : 'arcade.bluff.layHint') : t('arcade.bluff.roundOf', { round: v.round, rounds: v.rounds });
  const clock = { deadline: session.deadline, offset, total: v.seconds };
  const small = count > 4;
  const bubble = (id: string) => (say?.by === id && !pause && !over ? <Pop k={say.k} hold={1500} still={!motion}><View style={styles.say}><Text variant="captionStrong" numberOfLines={1} style={{ color: '#1B2622' }}>{say.text}</Text></View></Pop> : undefined);
  const chairs: Record<string, Anchor> = Object.fromEntries(seats.map((s, i) => {
    const id = v.seats[(at + i + 1) % count]!;
    return [`s${i}`, {
      at: s.name, side: s.side, wide: small ? 100 : 124,
      node: <ChairTag person={session.players.find((p) => p.id === id)} name={name(id)} line={t('arcade.bluff.points', { count: v.points[id]! })} active={(v.turn === id && v.phase === 'play' && !busy) || (lastCards && last!.by === id)} out={v.gone.includes(id)} badge={String(board.counts[id] ?? 0)} clock={clock} mark={bubble(id)} />,
    }];
  }));
  if (board.last && board.rank !== null && !pause && !over) {
    chairs.claim = { at: { x: 0, y: 0, z: PILE[1] + 1.55 }, side: 'under', wide: 230, plain: true, node: (
      <View style={styles.claim} pointerEvents="none" accessible accessibilityLiveRegion="polite">
        <Text variant="heading" style={{ color: colors.primaryInk }}>{claim(board.last.n, board.rank)}</Text>
        <Text variant="captionStrong" tone="secondary">{t('arcade.bluff.pile', { count: board.pile })}</Text>
      </View>
    ) };
  }
  const guess = picked.length > 0 && picked.some((c) => !isJoker(c)) ? rankOf(picked.find((c) => !isJoker(c))!) : null;

  // the picture is built once the phone has turned
  if (!held) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return (
    <>
      {fitting ? null : <StatusBar hidden={wide} />}
      <CardStage
        ref={stage} options={options} style={{ room: String(options.room), table: String(options.table), face: String(options.face), back: String(options.back) }} view={String(options.view)} motion={motion} time={FLY / 1000} most={190}
        label={t('arcade.bluff.boardLabel')} frame={FRAME} cards={cards} hand={wide ? 112 : handHigh(2, false)} wide={wide} cardLow={wide && pause} handLabel={t('arcade.bluff.myCards', { list: cardsOfMine.map((c) => (isJoker(c) ? t('arcade.bluff.joker') : cardName(t, c))).join(', ') })} chairs={chairs} shade={wide ? 90 : insets.bottom + 84}
        onTap={(key) => { if (key.includes('c')) pick(cardOf(key)); }} onDrop={(key, p) => drop(key, p.out)} onLand={(s) => audio.play('card', { volume: 0.2 + s * 0.2, rate: 0.8 })}
        top={(
          <View pointerEvents="box-none" style={wide ? { width: 216, marginLeft: insets.left, gap: 6 } : { gap: 6 }}>
            <MatchTop title={title} line={line} big={options.bigText} side={wide} onLeave={onLeave} onSettings={kit.openSettings} />
            <StageNotice error={error} connection={connection} watching={!playing && !over} />
          </View>
        )}
        over={(
          <View pointerEvents="box-none" style={wide ? { gap: 8 } : styles.row}>
            {canCall && !mustAnswer ? <Button compact flex={!wide} label={t('arcade.bluff.bluff')} onPress={doCall} /> : null}
            {myTurn && v.can.pass ? <Button compact flex={!wide} variant="secondary" label={t('arcade.bluff.pass')} disabled={pending} onPress={() => void send({ type: 'pass' })} /> : null}
            {myTurn && picked.length > 0 ? <Button compact flex={!wide} variant="inverse" label={v.rank === null ? t('arcade.bluff.lay', { count: picked.length }) : claim(picked.length, v.rank)} disabled={!free || pending} onPress={() => lay(picked, v.rank)} /> : null}
          </View>
        )}
        under={(
          <View pointerEvents="box-none" style={{ paddingTop: 4, paddingBottom: wide ? 8 : insets.bottom + 8 }}>
            <PlayerPlate id={meId} person={session.players.find((p) => p.id === meId)} name={name(meId)} active={v.turn === meId && v.phase === 'play' && !busy} deadline={session.deadline} offset={offset} total={v.seconds} score={String(v.points[meId]!)} line={t('arcade.bluff.cards', { count: cardsOfMine.length })} />
          </View>
        )}
        card={asking && myTurn && picked.length > 0 ? (
          <Pop k="ask" still={!motion}>
            <View style={styles.panel}>
              <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('arcade.bluff.whatSay', { count: picked.length })}</Text>
              <View style={styles.ranks}>
                {SIGNS.map((s, r) => (
                  <Pressable key={s} accessibilityRole="button" accessibilityLabel={claim(picked.length, r)} onPress={() => lay(picked, r)} style={({ pressed }) => [styles.rank, r === guess ? { borderColor: colors.primary } : null, { opacity: pressed ? 0.7 : 1 }]}>
                    <Text variant="heading" style={{ color: '#1B2622', fontSize: 19, lineHeight: 26 }}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </Pop>
        ) : mustAnswer ? (
          <Pop k={`last${v.seq}`} still={!motion}>
            <View style={styles.panel}>
              <Text variant="heading" style={{ textAlign: 'center' }}>{t('arcade.bluff.believe', { name: name(last!.by), claim: claim(last!.n, v.rank ?? 0) })}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button compact flex label={t('arcade.bluff.bluff')} disabled={!canCall} onPress={doCall} />
                <Button compact flex variant="inverse" label={t('arcade.bluff.trust')} disabled={pending} onPress={() => void send({ type: 'trust' })} />
              </View>
            </View>
          </Pop>
        ) : pause && v.result ? (
          <RoundCard
            title={t('arcade.bluff.roundWon', { name: name(v.result.by) })} line={v.result.cut ? t('arcade.bluff.cut') : undefined} still={!motion} deadline={session.deadline} offset={offset} total={BREAK_MS / 1000}
            rows={[...v.seats].sort((a, b) => v.points[b]! - v.points[a]!).map((id) => ({ key: id, name: name(id), note: id === v.result!.by ? `+${v.result!.gain}` : t('arcade.bluff.left', { count: v.result!.left[id] ?? 0 }), value: String(v.points[id]!), best: v.points[id] === best }))}
            ready={v.ready.includes(me ?? '')} waiting={!playing || !seated} onNext={() => void send({ type: 'next' })}
          />
        ) : undefined}
      >
        {call ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={call.hold} still={!motion}>
              <View style={[styles.callBox, { borderColor: call.ink }]} accessibilityLiveRegion="assertive">
                <Text variant="display" style={{ textAlign: 'center', color: call.ink, lineHeight: 58 }}>{call.text}</Text>
                {call.sub ? <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{call.sub}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
      </CardStage>
      {kit.sheet}
    </>
  );
}
