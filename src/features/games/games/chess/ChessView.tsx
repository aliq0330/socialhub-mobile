import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Button, Sheet, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StageNotice } from '../../components/StageNotice';
import { useCountdown } from '../../hooks/useGameRoom';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { usePlayback } from '../../kit/usePlayback';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { kingSquare, type Side } from './engine/board';
import type { ChessEvent, View as Match } from './engine/engine';
import { chessKit } from './kit';
import { FlatBoard } from './view/FlatBoard';
import { PieceArt } from './view/PieceArt';
import { lead, lost } from './view/men';
import { buildChess, type ChessScene } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0 },
  player: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, marginHorizontal: 12, paddingHorizontal: 10, height: 54, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: withAlpha(t.colors.surface, 0.92) },
  words: { flex: 1, minWidth: 0 },
  taken: { flexDirection: 'row' as const, alignItems: 'center' as const, height: 18 },
  clock: { minWidth: 78, height: 38, borderRadius: t.radius.md, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 8 },
  foot: { paddingHorizontal: 12, paddingTop: 8, gap: 8, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 10 },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '30%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 28, paddingVertical: 12, borderWidth: 1.5, borderColor: t.colors.primary, borderRadius: t.radius.md, backgroundColor: withAlpha(t.colors.background, 0.93) },
  promo: { flexDirection: 'row' as const, justifyContent: 'space-around' as const, paddingVertical: 12 },
});

const MOVE = 420;
const clockText = (ms: number): string => {
  const s = Math.max(0, ms) / 1000;
  if (s < 20) return s.toFixed(1);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

function Clock({ running, left, deadline, offset, onLow }: { running: boolean; left: number; deadline: string | null; offset: number; onLow?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const live = useCountdown(running ? deadline : null, offset, 100);
  const ms = running && live !== null ? live : left;
  // My turn without a deadline: a match on the phone without time limit.
  const free = running && deadline === null;
  const low = !free && ms < 20_000;
  const second = Math.ceil(ms / 1000);
  useEffect(() => { if (running && low && second > 0) onLow?.(); /* eslint-disable-next-line react-hooks/exhaustive-deps -- once a second */ }, [second, low, running]);
  return (
    <View style={[styles.clock, { backgroundColor: running ? (low ? colors.danger : colors.primary) : colors.surfaceSecondary }]} accessibilityRole="timer" accessibilityLabel={t('games.play.timeLeft', { count: second })}>
      <Text style={{ fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'], color: running ? (low ? colors.background : colors.onPrimary) : low ? colors.danger : colors.text }}>{free ? '∞' : clockText(ms)}</Text>
    </View>
  );
}

export function ChessView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(chessKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const mine: Side = me === v.black ? 'b' : 'w';
  const seated = me === v.white || me === v.black;
  const over = v.ending !== null;
  const flat = options.view === 'flat';

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<ChessScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [aim, setAim] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  const [call, setCall] = useState<{ k: number; text: string } | null>(null);
  /** My move, shown at once: the referee's answer comes a moment later. */
  const [ahead, setAhead] = useState<(Partial<ChessEvent> & { from: number; to: number; key: string }) | null>(null);
  const shownKey = useRef<string | null>(null);
  const keyOf = (seq: number, from: number, to: number) => `${seq}:${from}-${to}`;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const { now, pending: coming } = usePlayback(v.log, (e: ChessEvent) => (shownKey.current === keyOf(e.seq, e.from, e.to) ? 60 : ms(MOVE) + (e.taken === undefined ? 90 : 420)), (e) => {
    if (shownKey.current !== keyOf(e.seq, e.from, e.to)) {
      scene.current?.play(e, ms(MOVE) / 1000);
      audio.play('slide', { volume: 0.4 });
      if (flat) { audio.play(e.taken === undefined ? 'place' : 'capture', { volume: 0.8 }); }
      stage.current?.wake();
    }
  }, (e) => {
    setAhead(null);
    if (e.check) {
      audio.play('check');
      feel('heavy');
      if (v.ending !== 'mate') setCall({ k: e.seq, text: t('arcade.chess.check') });
    }
  });
  const busy = now !== null || coming.length > 0;
  const waiting = ahead !== null;

  useEffect(() => {
    if (!live || busy || waiting) return;
    scene.current?.sync(v.pos.board);
    stage.current?.wake();
  }, [live, busy, waiting, v]);

  const last = v.log.at(-1);
  const turnId = v.pos.turn === 'w' ? v.white : v.black;
  const myTurn = playing && seated && !over && turnId === me && !busy && !waiting && !pending;
  const own = useMemo(() => (myTurn ? [...new Set(v.moves.map((m) => m.from))] : []), [myTurn, v.moves]);
  const targets = useMemo(() => {
    if (chosen === null || !myTurn) return [];
    const seen = new Map<number, boolean>();
    for (const m of v.moves) if (m.from === chosen) seen.set(m.to, v.pos.board[m.to] !== '.' || (v.pos.board[chosen]!.toLowerCase() === 'p' && m.to === v.pos.ep));
    return [...seen].map(([to, takes]) => ({ to, takes }));
  }, [chosen, myTurn, v.moves, v.pos]);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const play = (from: number, to: number, piece?: string) => {
    const pawn = v.pos.board[from]!.toLowerCase() === 'p' && (to >> 3 === 7 || to >> 3 === 0);
    if (pawn && !piece && !options.autoQueen) { setPromo({ from, to }); return; }
    const p = pawn ? (piece ?? 'q') : undefined;
    const taken = v.pos.board[to] !== '.' ? to : v.pos.board[from]!.toLowerCase() === 'p' && to === v.pos.ep ? to + (v.pos.turn === 'w' ? -8 : 8) : undefined;
    const e = { from, to, ...(p ? { promo: p } : {}), ...(taken === undefined ? {} : { taken }), key: keyOf((last?.seq ?? 0) + 1, from, to) };
    setChosen(null);
    setAim(null);
    setPromo(null);
    shownKey.current = e.key;
    setAhead(e);
    scene.current?.play(e, ms(MOVE) / 1000);
    if (flat) audio.play(taken === undefined ? 'place' : 'capture', { volume: 0.8 });
    feel('pick');
    stage.current?.wake();
    void send({ type: 'move', from, to, ...(p ? { promo: p } : {}) }).then((ok) => { if (!ok) { shownKey.current = null; setAhead(null); } });
  };
  const choose = (from: number | null) => { setChosen(from); setAim(null); if (from !== null) { audio.play('tap', { volume: 0.6 }); feel('tap'); } };
  const tap = (square: number | null, piece: number | null) => {
    if (!myTurn) return;
    // A place to go first (the square, then the piece standing on it), then another piece of mine.
    const to = [square, piece].find((x) => x !== null && targets.some((g) => g.to === x)) ?? null;
    if (to !== null && chosen !== null) {
      if (options.confirm && aim !== to) { setAim(to); feel('tap'); return; }
      return play(chosen, to);
    }
    const from = [piece, square].find((x) => x !== null && own.includes(x)) ?? null;
    choose(from === chosen ? null : from);
  };
  const acts = useRef({ tap, play, choose, audio, feel });
  acts.current = { tap, play, choose, audio, feel };

  useEffect(() => {
    scene.current?.offer({ own, chosen, targets: options.hints ? targets : targets.filter((x) => x.to === aim), aim });
    stage.current?.wake();
  }, [live, own, chosen, targets, aim, options.hints]);
  const checked = !busy && !waiting && v.check ? kingSquare(v.pos.board, v.pos.turn) : null;
  const trail = useMemo(() => { const e = ahead ?? now ?? last; return options.lastMove && e ? [e.from, e.to] : []; }, [ahead, now, last, options.lastMove]);
  useEffect(() => { scene.current?.mark(trail, checked); stage.current?.wake(); }, [live, trail, checked]);
  useEffect(() => { scene.current?.seat(mine, options.view === 'top'); stage.current?.wake(); }, [live, mine, options.view]);

  const told = useRef(-1);
  useEffect(() => {
    if (!myTurn || told.current === v.log.length) return;
    told.current = v.log.length;
    if (!v.check) audio.play('turn', { volume: 0.5 });
    feel('tap');
  }, [myTurn, v.log.length, v.check, audio, feel]);

  const ended = over && !busy;
  useEffect(() => {
    if (!ended) return;
    const won = v.winner === me;
    audio.play(v.winner === null ? 'good' : won || !seated ? 'win' : 'lose');
    feel(won ? 'good' : 'heavy');
    if (live) { scene.current?.finale(v.winner === null ? null : v.winner === v.white ? 'w' : 'b'); stage.current?.wake(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the match ends
  }, [ended, live]);

  const shape = `${String(options.board)}|${String(options.pieces)}|${String(options.table)}|${motion}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [board, pieces, table] = shape.split('|') as [string, string, string];
    return buildChess(renderer, quality, { board, pieces, table, motion }, {
      tap: (sq, piece) => acts.current.tap(sq, piece),
      lift: (from) => acts.current.choose(from),
      drop: (from, to) => { if (to !== null) acts.current.play(from, to); },
      land: (kind, strength) => { acts.current.audio.play(kind === 'take' ? 'capture' : 'place', { volume: 0.35 + strength * 0.55, rate: 0.96 + Math.random() * 0.08 }); if (strength > 0.5) acts.current.feel(kind === 'take' ? 'hit' : 'tap'); },
    });
  }, [shape, motion]);

  const foe = mine === 'w' ? v.black : v.white;
  const title = over ? (v.winner === null ? t('games.results.draw') : t('games.results.won', { name: name(v.winner) })) : turnId === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(turnId) });
  const line = over ? t(`arcade.chess.end_${v.ending!}`) : v.check && !busy ? t('arcade.chess.checkHint') : myTurn && options.hints ? t(aim !== null ? 'arcade.chess.againHint' : chosen !== null ? 'arcade.chess.goHint' : 'arcade.chess.moveHint') : last ? t('arcade.chess.lastMove', { move: last.text }) : null;

  const row = (id: string) => {
    const side: Side = id === v.white ? 'w' : 'b';
    const got = lost(v.pos.board, side === 'w' ? 'b' : 'w');
    const plus = lead(v.pos.board, side);
    const active = turnId === id && !over;
    const person = session.players.find((p) => p.id === id);
    return (
      <View style={[styles.player, active ? { borderColor: colors.primary } : null]}>
        <Avatar name={personName(person)} uri={person?.avatarUrl ?? null} userId={id} size={34} />
        <View style={styles.words}>
          <Text variant="captionStrong" numberOfLines={1}>{`${name(id)} · ${t(side === 'w' ? 'arcade.chess.white' : 'arcade.chess.black')}`}</Text>
          <View style={styles.taken}>
            {got.map((p, i) => <View key={i} style={{ marginLeft: i > 0 && got[i - 1] === p ? -8 : 0 }}><PieceArt piece={p} size={17} /></View>)}
            {plus > 0 ? <Text variant="caption" tone="secondary" style={{ marginLeft: 4 }}>{`+${plus}`}</Text> : got.length === 0 ? <Text variant="caption" tone="secondary" numberOfLines={1}>{t('arcade.chess.noTaken')}</Text> : null}
          </View>
        </View>
        {v.free ? null : <Clock running={active} left={v.clock[id]!} deadline={session.deadline} offset={offset} onLow={id === me && options.lowTime ? () => audio.play('tick', { volume: 0.6 }) : undefined} />}
      </View>
    );
  };

  const offered = v.offer !== null && v.offer !== me && playing && seated && !over;
  const movesBox = useRef<ScrollViewInstance>(null);
  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} />
      {row(foe)}
      <StageNotice error={error} connection={connection} watching={!playing && !over} />
      <View style={styles.stage}>
        {flat ? (
          <FlatBoard board={v.pos.board} event={ahead ?? (now && shownKey.current !== keyOf(now.seq, now.from, now.to) ? { ...now, key: keyOf(now.seq, now.from, now.to) } : null)} eventMs={ms(260)} side={mine} theme={String(options.board)} coords={options.coords === true}
            chosen={chosen} aim={aim} targets={options.hints ? targets : []} last={trail} check={checked} onTap={(sq) => tap(sq, sq)} />
        ) : (
          <Stage3D
            key={shape} ref={stage} build={build} options={options} label={t('arcade.chess.boardLabel')}
            onReady={(s) => { scene.current = s as ChessScene; setLive((n) => n + 1); }}
          />
        )}
        {call ? (
          <View style={styles.call} pointerEvents="none"><Pop k={call.k} hold={900} still={!motion}><View style={styles.callBox}><Text variant="title">{call.text}</Text></View></Pop></View>
        ) : null}
      </View>
      {row(mine === 'w' ? v.white : v.black)}
      <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
        {options.moves && !over ? (
          <ScrollView ref={movesBox} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, minHeight: 20 }} onContentSizeChange={() => movesBox.current?.scrollToEnd({ animated: motion })}>
            {v.log.map((e, i) => (
              <Text key={e.seq} variant="caption" style={{ fontVariant: ['tabular-nums'], paddingRight: i % 2 ? 12 : 5, color: i === v.log.length - 1 ? colors.primaryInk : colors.textSecondary }}>{`${i % 2 === 0 ? `${i / 2 + 1}. ` : ''}${e.text}`}</Text>
            ))}
          </ScrollView>
        ) : null}
        {offered ? (
          <>
            <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('arcade.chess.offered', { name: name(v.offer!) })}</Text>
            <View style={styles.row}>
              <Button flex compact variant="secondary" label={t('arcade.chess.decline')} onPress={() => void send({ type: 'decline' })} />
              <Button flex compact label={t('arcade.chess.accept')} onPress={() => void send({ type: 'offer' })} />
            </View>
          </>
        ) : playing && seated && !over ? (
          <View style={styles.row}>
            {aim !== null && chosen !== null ? <Button flex compact label={t('arcade.chess.play')} onPress={() => play(chosen, aim)} /> : (
              <Button flex compact variant="secondary" disabled={v.offer === me || v.offered[me!] === v.log.length} label={v.offer === me ? t('arcade.chess.offerSent') : t('arcade.chess.offer')} onPress={() => void send({ type: 'offer' })} />
            )}
            <Button flex compact variant="secondary" icon="flag" label={t('arcade.chess.resign')} onPress={() => confirmAction({ title: t('arcade.chess.resign'), message: t('arcade.chess.resignAsk'), confirmLabel: t('arcade.chess.resign'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void send({ type: 'resign' }) })} />
          </View>
        ) : null}
      </View>
      <Sheet visible={promo !== null} title={t('arcade.chess.promote')} onClose={() => setPromo(null)}>
        <View style={styles.promo}>
          {(['q', 'r', 'b', 'n'] as const).map((k) => (
            <View key={k} style={{ alignItems: 'center', gap: 8 }}>
              <PieceArt piece={mine === 'w' ? k.toUpperCase() : k} size={56} />
              <Button compact variant="secondary" label={t(`arcade.chess.piece_${k}`)} onPress={() => { if (promo) play(promo.from, promo.to, k); }} />
            </View>
          ))}
        </View>
      </Sheet>
      {kit.sheet}
    </View>
  );
}
