import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { TRACK, YARD, type LudoEvent, type View as Match } from './engine/engine';
import { ludoKit } from './kit';
import { PAWN_INKS, buildLudo, type LudoScene } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0 },
  foot: { paddingHorizontal: 12, paddingTop: 10, gap: 8, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 10 },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '16%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 26, paddingVertical: 12, borderRadius: 999, borderWidth: 3, backgroundColor: withAlpha(t.colors.background, 0.92) },
});

const HOP = 165;
const ROLL = 1150;

export function LudoView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(ludoKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const seat = me && v.color[me] !== undefined ? v.color[me]! : 0;
  const over = session.phase === 'done';

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<LudoScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [call, setCall] = useState<{ k: number; text: string; color: string } | null>(null);
  const [thrown, setThrown] = useState<number | null>(null);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const wake = () => stage.current?.wake();
  const length = (e: LudoEvent): number => {
    if (e.kind === 'roll') return ms(ROLL) + 260;
    if (e.kind === 'finish') return ms(1500);
    if (e.kind === 'pass') return 0;
    return ms(HOP) * (e.from === YARD ? 2.2 : e.to! - e.from!) + (e.hit ? ms(HOP) * 4 : 0) + 140;
  };
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    const s = scene.current;
    if (e.kind === 'roll') {
      s?.roll(e.value, v.color[e.by]!, ms(ROLL) / 1000);
      audio.play('dice', { rate: 0.95 + Math.random() * 0.1 });
      setThrown(null);
    } else if (e.kind === 'move') {
      s?.move(v.color[e.by]!, e.pawn!, e.from!, e.to!, ms(HOP) / 1000, e.hit ? { color: v.color[e.hit.player]!, pawn: e.hit.pawn } : null);
      if (e.hit) setCall({ k: e.seq, color: PAWN_INKS[v.color[e.by]!]!, text: e.hit.player === me ? t('arcade.ludo.youHit') : t('arcade.ludo.hit', { name: name(e.hit.player) }) });
    } else if (e.kind === 'finish') {
      s?.celebrate(v.color[e.by]!);
      audio.play('win');
      feel('good');
      setCall({ k: e.seq, color: PAWN_INKS[v.color[e.by]!]!, text: e.by === me ? t('arcade.ludo.youHome', { place: e.value }) : t('arcade.ludo.home', { name: name(e.by), place: e.value }) });
    }
    wake();
  }, (e) => {
    if (e.kind === 'roll') {
      setThrown(e.value);
      if (e.value === 6) { audio.play('good', { volume: 0.7 }); if (e.by === me) feel('good'); }
    }
  });
  const busy = now !== null || coming.length > 0;

  // The picture always ends where the referee says: after the last movement, and when the scene has just been built.
  useEffect(() => {
    if (!live || busy) return;
    scene.current?.sync(Object.fromEntries(v.players.map((p) => [v.color[p]!, v.pawns[p]!])));
    stage.current?.wake();
  }, [live, busy, v]);

  const myTurn = playing && v.turn === me && !busy && !over && live > 0;
  const mustRoll = myTurn && v.dice === null;
  const mustMove = myTurn && v.dice !== null;
  const moves = useMemo(() => (mustMove ? v.moves : []), [mustMove, v.moves]);
  const target = (pawn: number | null) => (pawn === null || v.dice === null || !me ? null : v.pawns[me]![pawn] === YARD ? 0 : v.pawns[me]![pawn]! + v.dice);

  const send = async (action: { type: string; [key: string]: unknown }) => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); }
  };
  const roll = () => { if (!mustRoll || pending) return; feel('pick'); void send({ type: 'roll' }); };
  const pick = (pawn: number) => {
    if (!moves.includes(pawn) || pending) return;
    if (options.confirm && chosen !== pawn && moves.length > 1) { setChosen(pawn); audio.play('tap'); feel('tap'); return; }
    setChosen(null);
    feel('pick');
    void send({ type: 'move', pawn });
  };
  const acts = useRef({ roll, pick, audio, feel });
  acts.current = { roll, pick, audio, feel };

  useEffect(() => {
    scene.current?.offer(seat, moves, chosen, options.hints ? target(chosen) : null);
    scene.current?.ready(mustRoll);
    stage.current?.wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `target` follows from the listed values
  }, [live, moves, chosen, mustRoll, seat, options.hints]);
  useEffect(() => setChosen(null), [v.seq]);

  // My turn: a signal, and what the player lets the game do by itself.
  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    if (v.dice === null) { audio.play('turn', { volume: 0.7 }); feel('tap'); }
    const first = v.moves[0];
    const auto = v.dice === null ? (options.autoRoll ? () => acts.current.roll() : null) : options.autoMove && v.moves.length === 1 ? () => { setChosen(null); void act({ type: 'move', pawn: first }); } : null;
    if (!auto) return;
    const id = setTimeout(auto, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per state of the match
  }, [myTurn, v.seq]);

  useEffect(() => {
    scene.current?.seat(seat, options.view === 'top');
    stage.current?.wake();
  }, [live, seat, options.view]);

  const shape = `${String(options.table)}|${String(options.board)}|${String(options.pawn)}|${String(options.dice ?? 'classic')}|${motion}`;
  const taken = v.players.map((p) => v.color[p]!).join('');
  const each = v.pawns[v.players[0]!]!.length;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [table, board, pawn, dice] = shape.split('|') as [string, string, string, string];
    return buildLudo(renderer, quality, { table, board, pawn, dice, motion, colors: [...taken].map(Number), pawnsEach: each }, {
      pawn: (i) => acts.current.pick(i),
      tray: () => acts.current.roll(),
      hop: (kind, strength) => {
        const a = acts.current;
        if (kind === 'die') return a.feel('tap');
        a.audio.play(kind === 'hit' ? 'capture' : kind === 'home' ? 'home' : 'place', { volume: kind === 'step' ? 0.35 + strength * 0.45 : 1, rate: kind === 'step' ? 0.9 + strength * 0.25 : 1 });
        a.feel(kind === 'hit' ? 'heavy' : 'tap');
      },
    });
  }, [shape, motion, taken, each]);

  const mover = v.turn;
  const title = over ? t('games.results.won', { name: name(v.finished[0] ?? v.turn) }) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(mover) });
  const shown = v.dice !== null && !busy ? v.dice : thrown;
  const line = over ? null : mustRoll ? (options.hints ? t('arcade.ludo.rollHint') : null) : mustMove ? (options.hints ? t(chosen !== null ? 'arcade.ludo.againHint' : 'arcade.ludo.moveHint', { value: v.dice ?? 0 }) : null) : shown !== null ? t('arcade.ludo.threw', { value: shown }) : null;

  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={<TimeRing deadline={session.deadline} offset={offset} total={v.seconds} />} />
      <Seats
        me={me} motion={motion}
        seats={v.players.map((id) => {
          const home = v.pawns[id]!.filter((p) => p >= TRACK).length;
          const place = v.finished.indexOf(id);
          return { person: session.players.find((p) => p.id === id)!, color: PAWN_INKS[v.color[id]!]!, line: place >= 0 ? t('arcade.ludo.place', { place: place + 1 }) : t('arcade.ludo.homeCount', { home, all: v.pawns[id]!.length }), active: v.turn === id && !over, out: v.gone.includes(id) };
        })}
      />
      <View style={{ paddingTop: 6 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
      <View style={styles.stage}>
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.ludo.boardLabel')}
          onReady={(s) => { scene.current = s as LudoScene; setLive((n) => n + 1); }}
        />
        {call ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={1300} still={!motion}><View style={[styles.callBox, { borderColor: call.color }]}><Text variant="title" style={{ textAlign: 'center' }}>{call.text}</Text></View></Pop>
          </View>
        ) : null}
      </View>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
        {playing && !over ? (
          <View style={styles.row}>
            <Button
              flex icon="dice" loading={pending} disabled={!mustRoll && chosen === null}
              label={mustRoll ? t('arcade.ludo.roll') : mustMove ? (chosen !== null ? t('arcade.ludo.go') : t('arcade.ludo.choose')) : busy ? t('arcade.ludo.moving') : t('arcade.kit.turnOf', { name: name(mover) })}
              onPress={() => (mustRoll ? roll() : chosen !== null ? pick(chosen) : undefined)}
            />
          </View>
        ) : null}
      </View>
      <View style={{ backgroundColor: colors.background }}>{kit.sheet}</View>
    </View>
  );
}
