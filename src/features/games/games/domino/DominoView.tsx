import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { HudStage, PlayerPlate } from '../../kit/HudStage';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { RoundCard } from '../../kit/RoundCard';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { BREAK_MS, TILES, pipsOf, sideOf, type DominoEvent, type EndSide, type View as Match } from './engine/engine';
import { dominoKit } from './kit';
import { trayHeight } from './view/layout';
import { buildDomino, type DominoScene } from './view/scene';

const createStyles = (t: Theme) => ({
  foot: { gap: 6, paddingTop: 6 },
  row: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 12, minHeight: 44, alignItems: 'center' as const },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '30%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 28, paddingVertical: 12, borderWidth: 2, borderColor: t.colors.primary, borderRadius: t.radius.xl, backgroundColor: withAlpha(t.colors.background, 0.93) },
});

export function DominoView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(dominoKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const seated = me !== null && v.players.includes(me);
  const over = v.phase === 'done';
  const pairs = v.sides.some((s) => s.length > 1);

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<DominoScene | null>(null);
  const pads = useRef({ top: 150, bottom: 250 });
  const base = useRef(250);
  const high = useRef(800);
  const area = useRef({ y: 0, h: 112, foot: 0 });
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [call, setCall] = useState<{ k: string; text: string } | null>(null);
  /** The move I sent: shown before the answer is here. */
  const [sent, setSent] = useState<{ seq: number; tile: number; side: EndSide } | null>(null);
  const first = useRef(true);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const others = v.players.filter((id) => id !== me);
  // From my left round the table.
  const start = seated ? v.players.indexOf(me) : -1;
  const round = seated ? Array.from({ length: v.players.length - 1 }, (_, i) => v.players[(start + 1 + i) % v.players.length]!) : others;
  const around = round.join('|');

  const { now, pending: coming } = usePlayback(v.log, (e: DominoEvent) => (e.kind === 'lay' ? (sent?.seq === e.seq ? 120 : ms(620)) : e.kind === 'draw' ? ms(430) : e.kind === 'pass' ? ms(850) : e.kind === 'deal' ? 1100 : 900), (e) => {
    if (e.kind === 'lay') scene.current?.from(e.by === me ? null : round.indexOf(e.by));
    if (e.kind === 'draw' && e.by !== me) scene.current?.drawn(round.indexOf(e.by));
    if (e.kind === 'pass') { setCall({ k: `p${e.seq}`, text: e.by === me ? t('arcade.domino.youPass') : t('arcade.domino.pass', { name: name(e.by) }) }); audio.play('pass'); feel('tap'); }
    if (e.kind === 'deal') setCall({ k: `d${e.seq}`, text: t('arcade.domino.hand', { hand: v.hand }) });
    if (e.kind === 'hand') { audio.play('good'); feel('good'); }
    stage.current?.wake();
  }, () => {});
  const busy = now !== null || coming.length > 0;
  const quiet = useMemo(() => new Set(coming.map((e) => e.seq)), [coming]);

  // The chain without the tiles that are still on their way; my own move at once.
  const chain = useMemo(() => {
    const late = v.log.filter((e) => e.kind === 'lay' && quiet.has(e.seq) && e.seq !== now?.seq).length;
    const list = late > 0 ? v.chain.slice(0, Math.max(0, v.chain.length - late)) : v.chain;
    if (!sent || v.log.some((e) => e.seq >= sent.seq)) return list;
    const [a, b] = TILES[sent.tile]!;
    const open = v.ends ? v.ends[sent.side === 'l' ? 0 : 1] : a;
    return [...list, { tile: sent.tile, side: sent.side, by: me ?? '', out: a === open ? b : a }];
  }, [v, quiet, now, sent, me]);
  const hand = useMemo(() => {
    const mine = v.mine.filter((x) => x !== sent?.tile);
    return options.sort ? [...mine].sort((a, b) => pipsOf(a) - pipsOf(b) || a - b) : mine;
  }, [v.mine, sent, options.sort]);
  useEffect(() => { if (sent && v.log.some((e) => e.seq >= sent.seq)) setSent(null); }, [v.log, sent]);

  /** What the others hold and the stock, as far as the picture has got. */
  const held = useMemo(() => {
    const later = v.log.filter((e) => quiet.has(e.seq) && e.seq !== now?.seq);
    const draws = later.filter((e) => e.kind === 'draw');
    return { racks: around.split('|').filter(Boolean).map((id) => Math.max(0, (v.counts[id] ?? 0) + later.filter((e) => e.kind === 'lay' && e.by === id).length - draws.filter((e) => e.by === id).length)), stock: v.stock + draws.length };
  }, [v, quiet, now, around]);

  const myTurn = playing && seated && v.phase === 'move' && v.turn === me && !busy && !sent && !pending;
  const may = useMemo(() => (myTurn ? [...new Set(v.moves.map((m) => m.tile))] : []), [myTurn, v.moves]);
  const ends = useMemo(() => (chosen === null ? [] : v.moves.filter((m) => m.tile === chosen).map((m) => m.side)), [chosen, v.moves]);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const lay = (tile: number, side: EndSide) => {
    if (!myTurn) return;
    setChosen(null);
    scene.current?.from(null);
    setSent({ seq: v.seq + 1, tile, side });
    void send({ type: 'lay', tile, side }).then((ok) => { if (!ok) setSent(null); });
  };
  const pick = (tile: number) => {
    if (!myTurn) return;
    if (!may.includes(tile)) { audio.play('bad', { volume: 0.4 }); feel('bad'); return; }
    const fits = v.moves.filter((m) => m.tile === tile);
    // One place only: a second tap (or the first one, when moves need no second word) lays it.
    if (fits.length === 1 && (chosen === tile || !options.confirm)) { lay(tile, fits[0]!.side); return; }
    setChosen(tile);
    audio.play('tap', { volume: 0.6 });
    feel('pick');
  };
  const drop = (tile: number, side: EndSide | null) => {
    const fits = v.moves.filter((m) => m.tile === tile);
    if (!side || fits.length === 0) return;
    lay(tile, fits.find((m) => m.side === side)?.side ?? fits[0]!.side);
  };
  const hold = (tile: number) => { if (myTurn && may.includes(tile) && chosen !== tile) { setChosen(tile); feel('pick'); } };
  const acts = useRef({ pick, hold, drop, end: (_: EndSide) => {}, audio, feel });
  acts.current = { pick, hold, drop, end: (side) => { if (chosen !== null && ends.includes(side)) lay(chosen, side); }, audio, feel };

  useEffect(() => {
    if (!live) return;
    scene.current?.show({ chain, hand, may, chosen, ends, ...held, fresh: first.current });
    first.current = false;
    stage.current?.wake();
  }, [live, chain, hand, may, chosen, ends, held]);
  useEffect(() => { scene.current?.seat(String(options.view)); stage.current?.wake(); }, [live, options.view]);
  const trayAt = (bottom: number) => { scene.current?.tray(high.current - bottom + area.current.y, area.current.h); stage.current?.wake(); };

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.seq, audio, feel]);
  const canDraw = myTurn && v.mayDraw;
  const drew = useRef(-1);
  const draw = () => { if (drew.current === v.seq) return; drew.current = v.seq; void send({ type: 'draw' }).then((ok) => { if (!ok) drew.current = -1; }); };
  const auto = useRef(draw);
  auto.current = draw;
  useEffect(() => {
    if (!canDraw || !options.autoDraw) return;
    const id = setTimeout(() => auto.current(), 450);
    return () => clearTimeout(id);
  }, [canDraw, options.autoDraw, v.seq]);

  const ended = over && !busy;
  const won = v.winner !== null && me !== null && (v.sides[v.winner]?.includes(me) ?? false);
  useEffect(() => {
    if (!ended) return;
    audio.play(won || !seated ? 'win' : 'lose');
    feel(won ? 'good' : 'heavy');
    if (live && (won || !seated)) { scene.current?.finale(); stage.current?.wake(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended, live]);

  const shape = `${String(options.room)}|${String(options.tiles)}|${String(options.table)}|${motion}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [room, tiles, table] = shape.split('|') as [string, string, string];
    return buildDomino(renderer, quality, { room, tiles, table, motion }, {
      tile: (tile, dragged) => (dragged ? acts.current.hold(tile) : acts.current.pick(tile)),
      end: (side) => acts.current.end(side),
      drop: (tile, side) => acts.current.drop(tile, side),
      land: (kind, strength) => { acts.current.audio.play(kind === 'lay' ? 'lay' : 'take', { volume: 0.35 + strength * 0.6, rate: 0.94 + Math.random() * 0.12 }); if (kind === 'lay') acts.current.feel(strength > 0.9 ? 'hit' : 'tap'); },
    });
  }, [shape, motion]);

  const sideName = (i: number) => v.sides[i]!.map(name).join(' & ');
  const r = v.result;
  const result = !r ? '' : r.by < 0 ? t('arcade.domino.tie') : r.blocked ? t('arcade.domino.blocked') : t('arcade.domino.out', { name: sideName(r.by) });
  const title = over ? (v.winner === null ? t('games.results.draw') : t('games.results.won', { name: sideName(v.winner) })) : v.phase === 'break' && !busy ? result : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over ? t(`arcade.domino.end_${v.ending!}`) : myTurn && options.hints ? t(canDraw ? 'arcade.domino.drawHint' : chosen !== null && ends.length > 1 ? 'arcade.domino.endHint' : 'arcade.domino.hint') : t('arcade.domino.goal', { target: v.target });
  const person = (id: string) => session.players.find((p) => p.id === id);
  const seatColor = (id: string) => (pairs ? (sideOf(v, id) === 0 ? colors.primary : colors.info) : id === v.turn ? colors.primary : colors.textMuted);
  const tray = seated ? trayHeight(Math.max(hand.length, 7)) : 0;

  return (
    <HudStage
      shade={insets.bottom + 84}
      card={v.phase === 'break' && !busy && r ? (
        <RoundCard
          title={result} line={r.by >= 0 ? t('arcade.domino.gain', { name: sideName(r.by), count: r.points }) : undefined} still={!motion} deadline={session.deadline} offset={offset} total={BREAK_MS / 1000}
          rows={v.sides.map((s, i) => ({ key: String(i), name: sideName(i), note: t('arcade.domino.left', { count: s.reduce((n, p) => n + (r.left[p] ?? []).reduce((x, y) => x + pipsOf(y), 0), 0) }), value: `${v.points[i]} / ${v.target}`, best: r.by === i }))}
          ready={v.ready.includes(me ?? '')} waiting={!playing || !seated} onNext={() => void send({ type: 'next' })}
        />
      ) : undefined}
      onPads={(top, bottom, card, tall) => { pads.current = { top, bottom: bottom + card }; base.current = bottom; high.current = tall; scene.current?.pad(top, bottom + card); trayAt(bottom); }}
      stage={(
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.domino.boardLabel')}
          onReady={(s) => { const c = s as DominoScene; scene.current = c; first.current = true; c.pad(pads.current.top, pads.current.bottom); trayAt(base.current); setLive((n) => n + 1); }}
        />
      )}
      top={(
        <View pointerEvents="box-none" style={{ gap: 6 }}>
          <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={v.phase === 'move' && round.length > 1 ? <TimeRing deadline={session.deadline} offset={offset} total={v.seconds} size={44} /> : undefined} />
          {round.length === 1
            ? <PlayerPlate id={round[0]!} person={person(round[0]!)} name={name(round[0]!)} active={v.phase === 'move' && v.turn === round[0]} deadline={session.deadline} offset={offset} total={v.seconds} score={String(v.points[sideOf(v, round[0]!)] ?? 0)} line={t('arcade.domino.tiles', { count: v.counts[round[0]!] ?? 0 })} />
            : <Seats me={me} motion={motion} seats={round.filter((id) => person(id)).map((id) => ({ person: person(id)!, color: seatColor(id), line: t('arcade.domino.tiles', { count: v.counts[id] ?? 0 }), score: String(v.points[sideOf(v, id)] ?? 0), active: v.phase === 'move' && v.turn === id, out: v.gone.includes(id) }))} />}
          <StageNotice error={error} connection={connection} watching={!playing && !over} />
        </View>
      )}
      bottom={(
        <View pointerEvents="box-none" style={[styles.foot, { paddingBottom: insets.bottom + 8 }]}>
          {canDraw ? <View pointerEvents="box-none" style={styles.row}><Button flex compact icon="download-outline" label={t('arcade.domino.draw', { count: v.stock })} onPress={draw} /></View> : null}
          {seated ? <View style={{ height: tray }} pointerEvents="none" onLayout={(e) => { area.current = { ...area.current, y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; trayAt(base.current); }} accessible accessibilityLabel={t('arcade.domino.myTiles', { list: hand.map((x) => TILES[x]!.join('-')).join(', ') })} /> : null}
          {seated ? <PlayerPlate id={me} person={person(me)} name={name(me)} active={v.phase === 'move' && v.turn === me} deadline={session.deadline} offset={offset} total={v.seconds} score={String(v.points[sideOf(v, me)] ?? 0)} line={v.mode === 'draw' ? t('arcade.domino.stock', { count: v.stock }) : t('arcade.domino.tiles', { count: hand.length })} /> : null}
        </View>
      )}
    >
      {call && v.phase !== 'break' ? <View style={styles.call} pointerEvents="none"><Pop k={call.k} hold={900} still={!motion}><View style={styles.callBox}><Text variant="heading" style={{ textAlign: 'center', color: colors.text }}>{call.text}</Text></View></Pop></View> : null}
      {kit.sheet}
    </HudStage>
  );
}
