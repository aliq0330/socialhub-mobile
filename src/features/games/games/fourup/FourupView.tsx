import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, withAlpha, type Theme } from '@/core/theme';
import { Button } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StageNotice } from '../../components/StageNotice';
import { HudStage, PlayerPlate } from '../../kit/HudStage';
import { MatchTop } from '../../kit/MatchTop';
import { RoundCard } from '../../kit/RoundCard';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { GRIDS, openCols, rest } from './engine/board';
import { BREAK_MS, discOf, type FourEvent, type View as Match } from './engine/engine';
import { fourupKit } from './kit';
import { DISCS } from './skins';
import { buildFour, type FourScene } from './view/scene';

const createStyles = (t: Theme) => ({
  foot: { gap: 8, paddingTop: 6 },
  row: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 12 },
  round: { position: 'absolute' as const, left: 14, right: 14, bottom: 0 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: withAlpha(t.colors.text, 0.35) },
});
/** A fall, ms: long enough for the highest one with its bounce. */
const FALL = 760;

export function FourupView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(fourupKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const grid = GRIDS[v.cols]!;
  const seated = me !== null && v.players.includes(me);
  const over = v.phase === 'done';

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<FourScene | null>(null);
  const pads = useRef({ top: 150, bottom: 150 });
  const [low, setLow] = useState(150);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [col, setCol] = useState(Math.floor(v.cols / 2));
  /** My disc falls at once; the referee's answer comes a moment later. */
  const [ahead, setAhead] = useState<number | null>(null);
  const shown = useRef<{ round: number; cell: number } | null>(null);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const { now, pending: coming } = usePlayback(v.log, (e: FourEvent) => (e.kind === 'drop' ? (shown.current?.cell === e.cell && ahead !== null ? 420 : ms(FALL)) : e.kind === 'round' ? 900 : 1500), (e) => {
    const s = scene.current;
    if (e.kind === 'drop') { if (shown.current?.cell !== e.cell) s?.drop(e.cell!, discOf(v, e.by)); shown.current = null; }
    if (e.kind === 'round') {
      s?.line(e.line ?? []);
      audio.play((e.line?.length ?? 0) > 0 ? 'line' : 'good');
      feel('good');
    }
    if (e.kind === 'clear') s?.clear();
    stage.current?.wake();
  }, (e) => { if (e.kind === 'drop') setAhead(null); });
  const busy = now !== null || coming.length > 0;
  const waiting = ahead !== null;

  useEffect(() => {
    if (!live || busy || waiting) return;
    scene.current?.sync(v.cells);
    scene.current?.line(v.line);
    stage.current?.wake();
  }, [live, busy, waiting, v.cells, v.line]);

  const myTurn = playing && seated && v.phase === 'move' && v.turn === me && !busy && !waiting && !pending;
  const free = useMemo(() => openCols(v.cells, grid), [v.cells, grid]);
  const aim = free.includes(col) ? col : (free[Math.floor(free.length / 2)] ?? null);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const throwIn = (c: number) => {
    if (!myTurn) return;
    if (!free.includes(c)) { audio.play('bad', { volume: 0.5 }); feel('bad'); return; }
    if (options.confirm && c !== aim) { setCol(c); feel('pick'); return; }
    const cell = rest(v.cells, grid, c) * grid.cols + c;
    setCol(c);
    setAhead(cell);
    shown.current = { round: v.round, cell };
    scene.current?.drop(cell, discOf(v, me!));
    stage.current?.wake();
    void send({ type: 'drop', col: c }).then((ok) => { if (!ok) { shown.current = null; setAhead(null); } });
  };
  const aimAt = (c: number) => { setCol(c); feel('tap'); };
  const acts = useRef({ throwIn, aimAt, audio, feel });
  acts.current = { throwIn, aimAt, audio, feel };

  useEffect(() => {
    const who = v.phase === 'move' && !busy && !waiting ? discOf(v, v.turn) : 0;
    scene.current?.hover(who || 1, who ? (myTurn ? aim : Math.floor(v.cols / 2)) : null, myTurn);
    stage.current?.wake();
  }, [live, v, busy, waiting, myTurn, aim]);
  const last = ahead ?? v.log.filter((e) => e.kind !== 'round').at(-1)?.cell ?? null;
  useEffect(() => { scene.current?.mark(options.lastDisc ? last : null); stage.current?.wake(); }, [live, last, options.lastDisc]);
  useEffect(() => { scene.current?.seat(String(options.view)); stage.current?.wake(); }, [live, options.view]);

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.seq, audio, feel]);

  const ended = over && !busy;
  useEffect(() => {
    if (!ended) return;
    const won = v.winner === me;
    audio.play(v.winner === null ? 'good' : won || !seated ? 'win' : 'lose');
    feel(won ? 'good' : 'heavy');
    if (live && (v.winner === null || won || !seated)) { scene.current?.finale(); stage.current?.wake(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended, live]);

  const shape = `${String(options.room)}|${String(options.frame)}|${String(options.discs)}|${String(options.table)}|${v.cols}|${motion}|${options.quality === 'low'}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [room, frame, discs, table, cols] = shape.split('|') as [string, string, string, string, string];
    return buildFour(renderer, quality, { room, frame, discs, table, ...GRIDS[Number(cols)]!, motion }, {
      tap: (c) => acts.current.throwIn(c),
      aim: (c) => acts.current.aimAt(c),
      land: (strength) => { acts.current.audio.play('drop', { volume: 0.25 + strength * 0.75, rate: 0.92 + Math.random() * 0.14 }); if (strength > 0.4) acts.current.feel('hit'); },
      spill: () => { acts.current.audio.play('spill'); acts.current.feel('heavy'); },
    });
  }, [shape, motion]);

  const result = v.line.length > 0 && v.last ? (v.last === me ? t('arcade.fourup.youRound') : t('arcade.fourup.theirRound', { name: name(v.last) })) : t('arcade.fourup.drawRound');
  const title = over ? (v.winner === null ? t('games.results.draw') : t('games.results.won', { name: name(v.winner) })) : v.phase === 'break' ? result : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over ? t(`arcade.fourup.end_${v.ending!}`) : myTurn && options.hints ? t('arcade.fourup.hint') : t('arcade.fourup.round', { round: v.round, rounds: v.rounds });
  const set = DISCS[String(options.discs)] ?? DISCS.classic!;
  const plate = (id: string) => (
    <PlayerPlate
      id={id} person={session.players.find((p) => p.id === id)} name={name(id)} active={v.phase === 'move' && v.turn === id} deadline={session.deadline} offset={offset} total={v.seconds} score={String(v.wins[id] ?? 0)}
      token={<View style={[styles.dot, { backgroundColor: discOf(v, id) === 1 ? set.a.color : set.b.color }]} />}
      line={t('arcade.fourup.wins', { count: v.wins[id] ?? 0 })}
    />
  );
  const [mine, other] = seated && v.players[1] === me ? [v.players[1], v.players[0]] : v.players;

  return (
    <HudStage
      onPads={(top, bottom) => { pads.current = { top, bottom }; setLow(bottom); scene.current?.pad(top, bottom); stage.current?.wake(); }}
      stage={(
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.fourup.boardLabel')}
          onReady={(s) => { const c = s as FourScene; scene.current = c; c.pad(pads.current.top, pads.current.bottom); setLive(false); requestAnimationFrame(() => setLive(true)); }}
        />
      )}
      top={(
        <View style={{ gap: 6 }}>
          <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} />
          {plate(other)}
          <StageNotice error={error} connection={connection} watching={!playing && !over} />
        </View>
      )}
      bottom={(
        <View style={[styles.foot, { paddingBottom: insets.bottom + 10 }]}>
          {plate(mine)}
          {playing && seated && !over ? (
            <View style={styles.row}>
              <Button flex compact variant="secondary" icon="flag" label={t('arcade.chess.resign')} onPress={() => confirmAction({ title: t('arcade.chess.resign'), message: t('arcade.chess.resignAsk'), confirmLabel: t('arcade.chess.resign'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void send({ type: 'resign' }) })} />
              {options.confirm && myTurn && aim !== null ? <Button flex compact icon="arrow-down" label={t('arcade.fourup.drop')} onPress={() => throwIn(aim)} /> : null}
            </View>
          ) : null}
        </View>
      )}
    >
      {v.phase === 'break' && !busy ? (
        <View style={[styles.round, { bottom: low + 8 }]} pointerEvents="box-none">
          <RoundCard
            title={result} line={t('arcade.fourup.round', { round: v.round, rounds: v.rounds })} still={!motion} deadline={session.deadline} offset={offset} total={BREAK_MS / 1000}
            rows={v.players.map((p) => ({ key: p, name: name(p), value: String(v.wins[p] ?? 0), best: v.last === p && v.line.length > 0 }))}
            ready={v.ready.includes(me ?? '')} waiting={!playing || !seated} onNext={() => void send({ type: 'next' })}
          />
        </View>
      ) : null}
      {kit.sheet}
    </HudStage>
  );
}
