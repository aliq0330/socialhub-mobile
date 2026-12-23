import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StageNotice } from '../../components/StageNotice';
import { HudStage, PlayerPlate } from '../../kit/HudStage';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { count, type Move, type Side } from './engine/board';
import type { CheckersEvent, View as Match } from './engine/engine';
import { checkersKit } from './kit';
import { MEN } from './skins';
import { buildCheckers, type CheckersScene } from './view/scene';

const createStyles = (t: Theme) => ({
  foot: { gap: 8, paddingTop: 6 },
  row: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 12 },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '30%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 28, paddingVertical: 12, borderWidth: 2, borderColor: t.colors.primary, borderRadius: t.radius.xl, backgroundColor: withAlpha(t.colors.background, 0.93) },
  men: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.5) },
});
/** One jump, ms. */
const HOP = 330;
const keyOf = (seq: number, from: number, path: readonly number[]) => `${seq}:${from}-${path.join('-')}`;

export function CheckersView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(checkersKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const mine: Side = me === v.black ? 'b' : 'w';
  const seated = me === v.white || me === v.black;
  const over = v.ending !== null;

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<CheckersScene | null>(null);
  const pads = useRef({ top: 150, bottom: 150 });
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  /** Squares already chosen of a capture with several ways. */
  const [way, setWay] = useState<number[]>([]);
  const [call, setCall] = useState<{ k: string; text: string } | null>(null);
  /** My move, shown at once: the referee's answer comes a moment later. */
  const [ahead, setAhead] = useState<Move | null>(null);
  const shownKey = useRef<string | null>(null);
  const jumps = useRef(0);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const { now, pending: coming } = usePlayback(v.log, (e: CheckersEvent) => (shownKey.current === keyOf(e.seq, e.from, e.path) ? 60 : ms(HOP) * e.path.length + (e.takes.length > 0 ? 420 : 90) + (e.crowned ? 500 : 0)), (e) => {
    if (shownKey.current === keyOf(e.seq, e.from, e.path)) return;
    jumps.current = 0;
    scene.current?.play(e, ms(HOP) / 1000);
    stage.current?.wake();
  }, () => setAhead(null));
  const busy = now !== null || coming.length > 0;
  const waiting = ahead !== null;

  useEffect(() => {
    if (!live || busy || waiting) return;
    scene.current?.sync(v.board);
    stage.current?.wake();
  }, [live, busy, waiting, v]);

  const last = v.log.at(-1);
  const turnId = v.turn === 'w' ? v.white : v.black;
  const myTurn = playing && seated && !over && turnId === me && !busy && !waiting && !pending;
  const must = v.moves.length > 0 && v.moves[0]!.takes.length > 0;
  const own = useMemo(() => (myTurn ? [...new Set(v.moves.map((m) => m.from))] : []), [myTurn, v.moves]);
  /** The moves that still fit what was tapped so far. */
  const open = useMemo(() => (chosen === null || !myTurn ? [] : v.moves.filter((m) => m.from === chosen && way.every((q, i) => m.path[i] === q))), [chosen, myTurn, v.moves, way]);
  const targets = useMemo(() => [...new Set(open.flatMap((m) => [m.path[way.length]!, m.path.at(-1)!]))].filter((q) => q !== undefined), [open, way]);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const choose = (from: number | null) => { setChosen(from); setWay([]); if (from !== null) { audio.play('tap', { volume: 0.6 }); feel('pick'); } };
  const play = (m: Move) => {
    setChosen(null);
    setWay([]);
    shownKey.current = keyOf((last?.seq ?? 0) + 1, m.from, m.path);
    jumps.current = 0;
    setAhead(m);
    scene.current?.play(m, ms(HOP) / 1000);
    stage.current?.wake();
    // The answer may come before the last jump has landed: my own move is waited for here.
    void send({ type: 'move', from: m.from, path: m.path }).then((ok) => { if (!ok) { shownKey.current = null; setAhead(null); } });
  };
  /** A square to go to: plays when only one way ends there, otherwise the next square of the way is asked for. */
  const go = (to: number, from = chosen): boolean => {
    const fits = from === chosen ? open : v.moves.filter((m) => m.from === from);
    const ends = fits.filter((m) => m.path.at(-1) === to);
    const only = ends[0];
    if (only && (ends.length === 1 || ends.every((m) => m.takes.join() === only.takes.join()) || only.path.length === way.length + 1)) { play(only); return true; }
    if (fits.some((m) => m.path[way.length] === to)) { setChosen(from); setWay((w) => [...w, to]); feel('tap'); return true; }
    if (ends.length > 0) { setCall({ k: `w${v.log.length}${way.length}`, text: t('arcade.checkers.whichWay') }); return true; }
    return false;
  };
  const tap = (q: number | null) => {
    if (!myTurn || q === null) return;
    if (chosen !== null && targets.includes(q) && go(q)) return;
    if (own.includes(q)) { choose(q === chosen ? null : q); return; }
    if (v.board[q] !== '.' && must && options.hints) setCall({ k: `m${v.log.length}${q}`, text: t('arcade.checkers.mustTake') });
    choose(null);
  };
  const acts = useRef({ tap, go, choose, audio, feel });
  acts.current = { tap, go, choose, audio, feel };

  useEffect(() => {
    const free = chosen === null && options.must && must ? own : chosen === null && options.hints ? own : [];
    scene.current?.offer({ own, chosen: chosen, targets: options.hints || way.length > 0 ? targets : [], way: free });
    stage.current?.wake();
  }, [live, own, chosen, targets, way, must, options.hints, options.must]);
  const trail = useMemo(() => { const e = ahead ?? now ?? last; return options.lastMove && e ? [e.from, ...e.path] : []; }, [ahead, now, last, options.lastMove]);
  useEffect(() => { scene.current?.mark(trail); stage.current?.wake(); }, [live, trail]);
  useEffect(() => { scene.current?.seat(mine, String(options.view)); stage.current?.wake(); }, [live, mine, options.view]);

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.log.length) return;
    told.current = v.log.length;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.log.length, audio, feel]);

  const ended = over && !busy;
  useEffect(() => {
    if (!ended) return;
    const won = v.winner === me;
    audio.play(v.winner === null ? 'good' : won || !seated ? 'win' : 'lose');
    feel(won ? 'good' : 'heavy');
    if (live) { scene.current?.finale(v.winner === null ? null : v.winner === v.white ? 'w' : 'b'); stage.current?.wake(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended, live]);

  const shape = `${String(options.room)}|${String(options.board)}|${String(options.pieces)}|${String(options.table)}|${v.rules}|${motion}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [room, board, men, table] = shape.split('|') as [string, string, string, string];
    return buildCheckers(renderer, quality, { room, board, men, table, rules: v.rules, motion }, {
      tap: (q) => acts.current.tap(q),
      lift: (from) => acts.current.choose(from),
      drop: (from, to) => { if (to !== null) acts.current.go(to, from); },
      land: (kind, strength) => {
        const { audio: a, feel: f } = acts.current;
        if (kind === 'crown') { a.play('crown'); f('good'); return; }
        // Every further man of one move sounds a little higher.
        if (kind === 'take') { a.play('capture', { volume: strength, rate: Math.min(1.6, 0.95 + jumps.current * 0.12) }); jumps.current += 1; f('hit'); } else { a.play('place', { volume: 0.3 + strength * 0.55, rate: 0.95 + Math.random() * 0.1 }); if (strength > 0.5) f('tap'); }
      },
    });
  }, [shape, motion, v.rules]);

  const title = over ? (v.winner === null ? t('games.results.draw') : t('games.results.won', { name: name(v.winner) })) : turnId === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(turnId) });
  const line = over ? t(`arcade.checkers.end_${v.ending!}`) : myTurn && options.hints ? t(way.length > 0 ? 'arcade.checkers.nextHint' : chosen !== null ? 'arcade.checkers.goHint' : must ? 'arcade.checkers.takeHint' : 'arcade.checkers.moveHint') : t(`arcade.checkers.rules_${v.rules}`);
  const set = MEN[String(options.pieces)] ?? MEN.wood!;
  const plate = (id: string) => {
    const side: Side = id === v.white ? 'w' : 'b';
    const n = count(v.board, side);
    return (
      <PlayerPlate
        id={id} person={session.players.find((p) => p.id === id)} name={name(id)} active={turnId === id && !over} deadline={session.deadline} offset={offset} total={v.seconds} score={String(n.men + n.kings)}
        line={<View style={styles.men}><View style={[styles.dot, { backgroundColor: set[side].color }]} /><Text variant="caption" tone="secondary" numberOfLines={1}>{`${t(side === 'w' ? 'arcade.checkers.light' : 'arcade.checkers.dark')}${n.kings > 0 ? ` · ${t('arcade.checkers.kings', { count: n.kings })}` : ''}`}</Text></View>}
      />
    );
  };
  const offered = v.offer !== null && v.offer !== me && playing && seated && !over;

  return (
    <HudStage
      onPads={(top, bottom) => { pads.current = { top, bottom }; scene.current?.pad(top, bottom); stage.current?.wake(); }}
      stage={(
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.checkers.boardLabel')}
          onReady={(s) => { const c = s as CheckersScene; scene.current = c; c.pad(pads.current.top, pads.current.bottom); setLive((n) => n + 1); }}
        />
      )}
      top={(
        <View pointerEvents="box-none" style={{ gap: 6 }}>
          <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} />
          {plate(mine === 'w' ? v.black : v.white)}
          <StageNotice error={error} connection={connection} watching={!playing && !over} />
        </View>
      )}
      bottom={(
        <View pointerEvents="box-none" style={[styles.foot, { paddingBottom: insets.bottom + 10 }]}>
          {plate(mine === 'w' ? v.white : v.black)}
          {offered ? (
            <View pointerEvents="box-none" style={{ gap: 6 }}>
              <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('arcade.chess.offered', { name: name(v.offer!) })}</Text>
              <View pointerEvents="box-none" style={styles.row}>
                <Button flex compact variant="secondary" label={t('arcade.chess.decline')} onPress={() => void send({ type: 'decline' })} />
                <Button flex compact label={t('arcade.chess.accept')} onPress={() => void send({ type: 'offer' })} />
              </View>
            </View>
          ) : playing && seated && !over ? (
            <View pointerEvents="box-none" style={styles.row}>
              <Button flex compact variant="secondary" disabled={v.offer === me || v.offered[me!] === v.log.length} label={v.offer === me ? t('arcade.chess.offerSent') : t('arcade.chess.offer')} onPress={() => void send({ type: 'offer' })} />
              <Button flex compact variant="secondary" icon="flag" label={t('arcade.chess.resign')} onPress={() => confirmAction({ title: t('arcade.chess.resign'), message: t('arcade.chess.resignAsk'), confirmLabel: t('arcade.chess.resign'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void send({ type: 'resign' }) })} />
            </View>
          ) : null}
        </View>
      )}
    >
      {call ? <View style={styles.call} pointerEvents="none"><Pop k={call.k} hold={1100} still={!motion}><View style={styles.callBox}><Text variant="heading" style={{ textAlign: 'center', color: colors.text }}>{call.text}</Text></View></Pop></View> : null}
      {kit.sheet}
    </HudStage>
  );
}
