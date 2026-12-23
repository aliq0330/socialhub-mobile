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
import { RoundCard } from '../../kit/RoundCard';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { openPits, sow, storeOf } from './engine/board';
import { BREAK_MS, sideOf, sowMs, type MangalaEvent, type View as Match } from './engine/engine';
import { mangalaKit } from './kit';
import { buildMangala, type MangalaScene } from './view/scene';

const createStyles = (t: Theme) => ({
  foot: { gap: 8, paddingTop: 6 },
  row: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 12 },
  round: { position: 'absolute' as const, left: 14, right: 14 },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '32%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 28, paddingVertical: 12, borderWidth: 2, borderColor: t.colors.primary, borderRadius: t.radius.xl, backgroundColor: withAlpha(t.colors.background, 0.93) },
});
/** One stone, ms (the engine counts the same time in `sowMs`). */
const BEAT = 190;
/** Points are kept in halves. */
const half = (n: number): string => `${Math.floor(n / 2)}${n % 2 ? '½' : ''}`;

export function MangalaView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(mangalaKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const seated = me !== null && v.players.includes(me);
  const mine: 0 | 1 = seated ? sideOf(v, me) : 0;
  const over = v.phase === 'done';

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<MangalaScene | null>(null);
  const pads = useRef({ top: 150, bottom: 150 });
  const [low, setLow] = useState(150);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [call, setCall] = useState<{ k: string; text: string } | null>(null);
  /** The hollow I emptied: its stones go round at once, the answer comes meanwhile. */
  const [ahead, setAhead] = useState<number | null>(null);
  const shown = useRef<number | null>(null);
  const started = useRef(0);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const { now, pending: coming } = usePlayback(v.log, (e: MangalaEvent) => {
    if (e.kind !== 'sow') return e.kind === 'set' ? 300 : 1300;
    const full = ms(sowMs(e)) + 150;
    return shown.current === e.seq ? Math.max(120, full - (Date.now() - started.current)) : full;
  }, (e) => {
    if (e.kind === 'sow' && shown.current !== e.seq) { scene.current?.sow({ pit: e.pit!, path: e.path!, from: e.from, won: e.won, side: sideOf(v, e.by), sweep: e.sweep }, ms(BEAT) / 1000); stage.current?.wake(); }
    if (e.kind === 'deal') setCall({ k: `d${e.seq}`, text: t('arcade.mangala.setNumber', { set: v.set }) });
  }, (e) => {
    if (e.kind !== 'sow') return;
    setAhead(null);
    if (e.sweep) return;
    if (e.end === 'again') { setCall({ k: `a${e.seq}`, text: t('arcade.mangala.again') }); audio.play('good'); feel('good'); } else if (e.end === 'even') setCall({ k: `e${e.seq}`, text: t('arcade.mangala.even', { count: e.won ?? 0 }) });
    else if (e.end === 'empty' && (e.won ?? 0) > 0) setCall({ k: `x${e.seq}`, text: t('arcade.mangala.empty', { count: e.won ?? 0 }) });
  });
  const busy = now !== null || coming.length > 0;
  const waiting = ahead !== null;

  useEffect(() => {
    if (!live || busy || waiting) return;
    scene.current?.sync(v.board);
    stage.current?.wake();
  }, [live, busy, waiting, v.board]);

  const myTurn = playing && seated && v.phase === 'move' && v.turn === me && !busy && !waiting && !pending;
  const open = useMemo(() => (myTurn ? openPits(v.board, mine) : []), [myTurn, v.board, mine]);
  const end = useMemo(() => (chosen !== null && open.includes(chosen) ? sow(v.board, mine, chosen).path.at(-1) ?? null : null), [chosen, open, v.board, mine]);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const play = (pit: number) => {
    setChosen(null);
    setAhead(pit);
    shown.current = v.seq + 1;
    started.current = Date.now();
    scene.current?.sow({ pit, side: mine, ...sow(v.board, mine, pit) }, ms(BEAT) / 1000);
    stage.current?.wake();
    void send({ type: 'sow', pit }).then((ok) => { if (!ok) { shown.current = null; setAhead(null); } });
  };
  const tap = (pit: number | null) => {
    if (!myTurn) return;
    if (pit === null || !open.includes(pit)) { setChosen(null); return; }
    if (options.confirm && pit !== chosen) { setChosen(pit); audio.play('tap', { volume: 0.6 }); feel('pick'); return; }
    play(pit);
  };
  const acts = useRef({ tap, audio, feel });
  acts.current = { tap, audio, feel };

  useEffect(() => { scene.current?.offer(options.hints ? open : [], chosen, options.hints ? end : null); stage.current?.wake(); }, [live, open, chosen, end, options.hints]);
  useEffect(() => { scene.current?.mark(v.log.filter((e) => e.kind === 'sow').at(-1)?.path?.at(-1) ?? null); }, [live, v.log]);
  useEffect(() => { scene.current?.numbers(options.numbers === true); stage.current?.wake(); }, [live, options.numbers]);
  useEffect(() => { scene.current?.seat(mine, String(options.lie), String(options.view)); stage.current?.wake(); }, [live, mine, options.lie, options.view]);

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
    if (live) { scene.current?.finale(v.winner === null ? null : sideOf(v, v.winner)); stage.current?.wake(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended, live]);

  const shape = `${String(options.room)}|${String(options.board)}|${String(options.stones)}|${String(options.table)}|${motion}|${options.quality === 'low'}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [room, board, stones, table] = shape.split('|') as [string, string, string, string];
    return buildMangala(renderer, quality, { room, board, stones, table, motion }, {
      tap: (pit) => acts.current.tap(pit),
      land: (kind, step) => {
        const { audio: a, feel: f } = acts.current;
        // Every stone of a round sounds a little higher than the one before.
        if (kind === 'stone' || kind === 'store') { a.play(kind, { volume: 0.7, rate: Math.min(1.7, 0.9 + step * 0.055) }); f('tap'); } else { a.play(kind); f(kind === 'take' ? 'hit' : 'pick'); }
      },
    });
  }, [shape, motion]);

  const best = v.history.at(-1);
  const result = best && best[0] !== best[1] ? (() => { const p = v.players[best[0] > best[1] ? 0 : 1]; return p === me ? t('arcade.mangala.youSet') : t('arcade.mangala.theirSet', { name: name(p) }); })() : t('arcade.mangala.evenSet');
  const title = over ? (v.winner === null ? t('games.results.draw') : t('games.results.won', { name: name(v.winner) })) : v.phase === 'break' && !busy ? result : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over ? t(`arcade.mangala.end_${v.ending!}`) : myTurn && options.hints ? t(chosen !== null ? 'arcade.mangala.goHint' : options.confirm ? 'arcade.mangala.pickHint' : 'arcade.mangala.hint') : t('arcade.mangala.set', { set: v.set, sets: v.sets });
  const plate = (side: 0 | 1) => {
    const id = v.players[side];
    return <PlayerPlate id={id} person={session.players.find((p) => p.id === id)} name={name(id)} active={v.phase === 'move' && v.turn === id} deadline={session.deadline} offset={offset} total={v.seconds} score={half(v.points[id] ?? 0)} line={t('arcade.mangala.stones', { count: v.board[storeOf(side)]! })} />;
  };
  const other: 0 | 1 = mine === 0 ? 1 : 0;

  return (
    <HudStage
      onPads={(top, bottom) => { pads.current = { top, bottom }; setLow(bottom); scene.current?.pad(top, bottom); stage.current?.wake(); }}
      stage={(
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.mangala.boardLabel')}
          onReady={(s) => { const c = s as MangalaScene; scene.current = c; c.pad(pads.current.top, pads.current.bottom); setLive(false); requestAnimationFrame(() => setLive(true)); }}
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
              {options.confirm && chosen !== null && myTurn ? <Button flex compact icon="hand-left-outline" label={t('arcade.mangala.sow')} onPress={() => play(chosen)} /> : null}
            </View>
          ) : null}
        </View>
      )}
    >
      {call && v.phase !== 'break' ? <View style={styles.call} pointerEvents="none"><Pop k={call.k} hold={1200} still={!motion}><View style={styles.callBox}><Text variant="heading" style={{ textAlign: 'center', color: colors.text }}>{call.text}</Text></View></Pop></View> : null}
      {v.phase === 'break' && !busy ? (
        <View style={[styles.round, { bottom: low + 8 }]} pointerEvents="box-none">
          <RoundCard
            title={result} line={t('arcade.mangala.set', { set: v.set, sets: v.sets })} still={!motion} deadline={session.deadline} offset={offset} total={BREAK_MS / 1000}
            rows={v.players.map((p, i) => ({ key: p, name: name(p), note: t('arcade.mangala.stones', { count: best?.[i as 0 | 1] ?? 0 }), value: half(v.points[p] ?? 0), best: !!best && best[i as 0 | 1] > best[i === 0 ? 1 : 0] }))}
            ready={v.ready.includes(me ?? '')} waiting={!playing || !seated} onNext={() => void send({ type: 'next' })}
          />
        </View>
      ) : null}
      {kit.sheet}
    </HudStage>
  );
}
