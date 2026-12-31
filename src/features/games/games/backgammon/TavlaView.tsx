import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { DieFace } from '../../kit/DieFace';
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

import { BREAK_MS, mayDouble, type TavlaEvent, type View as Match } from './engine/engine';
import { MEN, applyHop, legalHops, pips, spread, type Hop, type Men } from './engine/moves';
import { backgammonKit } from './kit';
import { goals } from './view/places';
import { MEN_INKS } from './skins';
import { buildTavla, type TavlaScene } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0 },
  foot: { paddingHorizontal: 12, paddingTop: 10, gap: 10, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 10, alignItems: 'center' as const },
  // Dice, question and buttons come and go in places of a fixed height: the board above them must never change its size.
  dice: { flexDirection: 'row' as const, gap: 6, alignItems: 'center' as const, justifyContent: 'center' as const, minHeight: 28 },
  buttons: { minHeight: 56 },
  notice: { height: 6, zIndex: 2 },
  call: { position: 'absolute' as const, left: 16, right: 16, top: '32%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 26, paddingVertical: 14, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.background, 0.94), alignItems: 'center' as const, gap: 4 },
});

const ROLL = 1150;
const HOP = 400;

export function TavlaView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(backgammonKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const seated = me !== null && v.players.includes(me);
  const meId = seated ? me! : v.players[0];
  const foeId = v.players[0] === meId ? v.players[1] : v.players[0];
  const over = v.phase === 'done';
  const inks = MEN_INKS[String(options.men)] ?? MEN_INKS.ivory!;
  const myInk = v.players[0] === meId ? 0 : 1;

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<TavlaScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ seq: number; hops: Hop[] }>({ seq: -1, hops: [] });
  const [chosen, setChosen] = useState<number | null>(null);
  const [sent, setSent] = useState(-1);
  const [call, setCall] = useState<{ k: number; text: string; sub?: string } | null>(null);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const wake = () => stage.current?.wake();

  const length = (e: TavlaEvent): number => {
    switch (e.kind) {
      case 'open': return ms(1500) + 700;
      case 'roll': return ms(ROLL) + 220;
      case 'play': return sent === e.seq ? 30 : e.hops!.reduce((a, h) => a + ms(HOP) * (h.hit ? 1.5 : 1.02), 0) + 160;
      case 'pass': return 1300;
      case 'game': return 1700;
      default: return 1100;
    }
  };
  const { now, pending: coming } = usePlayback(v.log, length, (e) => {
    const s = scene.current;
    const side = e.by === meId ? 0 : 1;
    if (e.kind === 'open') {
      s?.roll(0, [e.dice![myInk]!, e.dice![1 - myInk]!], ms(ROLL) / 1000);
      audio.play('dice');
      setCall({ k: e.seq, text: e.by === me ? t('arcade.backgammon.youStart') : t('arcade.backgammon.starts', { name: name(e.by) }), sub: t('arcade.backgammon.higher') });
    } else if (e.kind === 'roll') {
      s?.roll(side, e.dice!, ms(ROLL) / 1000);
      audio.play('dice', { rate: 0.95 + Math.random() * 0.1 });
    } else if (e.kind === 'play') {
      if (sent !== e.seq) s?.play(side, e.hops!, ms(HOP) / 1000);
    } else if (e.kind === 'pass') {
      setCall({ k: e.seq, text: t('arcade.backgammon.noMove'), sub: name(e.by) });
      audio.play('bad', { volume: 0.5 });
    } else if (e.kind === 'double') setCall({ k: e.seq, text: t('arcade.backgammon.doubled'), sub: name(e.by) });
    else if (e.kind === 'take') setCall({ k: e.seq, text: t('arcade.backgammon.took'), sub: name(e.by) });
    else {
      s?.celebrate(side);
      const won = e.by === me;
      audio.play(won || !seated ? 'win' : 'lose');
      feel(won ? 'good' : 'heavy');
      setCall({ k: e.seq, text: e.mars ? t('arcade.backgammon.mars') : won ? t('arcade.backgammon.youWonGame') : t('games.results.won', { name: name(e.by) }), sub: t('arcade.backgammon.points', { count: e.points! }) });
    }
    wake();
  }, (e) => { if (e.kind === 'roll' && e.dice![0] === e.dice![1]) { audio.play('good', { volume: 0.7 }); if (e.by === me) feel('good'); } });
  const busy = now !== null || coming.length > 0;

  const myTurn = playing && seated && v.turn === me && !busy && !over && live > 0;
  const moving = myTurn && v.phase === 'move' && sent !== v.seq + 1;
  const hops = useMemo(() => (moving && draft.seq === v.seq ? draft.hops : []), [moving, draft, v.seq]);
  // My board with the hops I have made so far.
  const here = useMemo(() => {
    let men: Men = v.men[meId]!;
    let foe: Men = v.men[foeId]!;
    const left = v.phase === 'move' ? spread(v.dice) : [];
    for (const h of hops) { ({ men, foe } = applyHop(men, foe, h)); left.splice(left.indexOf(h.die), 1); }
    return { men, foe, left };
  }, [v, hops, meId, foeId]);
  const legal = useMemo(() => (moving && here.men[0] !== MEN ? legalHops(here.men, here.foe, here.left) : []), [moving, here]);
  const own = useMemo(() => [...new Set(legal.map((h) => h.from))], [legal]);
  const ways = useMemo(() => (chosen === null || !own.includes(chosen) ? [] : goals(here.men, here.foe, here.left, chosen)), [chosen, own, here]);
  const complete = moving && legal.length === 0;

  useEffect(() => {
    if (!live || busy) return;
    if (sent > v.seq) return;
    scene.current?.sync(here.men, here.foe);
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- my own hops are animated by `go`, not here
  }, [live, busy, v, sent]);
  // Opened in the middle of a turn: the dice lie there already.
  useEffect(() => {
    if (!live) return;
    if (!busy && v.dice.length > 0) scene.current?.show(v.turn === meId ? 0 : 1, v.dice);
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per scene
  }, [live]);

  const send = async (action: { type: string; [key: string]: unknown }): Promise<boolean> => {
    setError(null);
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); return false; }
    return true;
  };
  const go = (list: readonly Hop[]) => {
    scene.current?.play(0, list, ms(HOP * 0.7) / 1000);
    setDraft({ seq: v.seq, hops: [...hops, ...list] });
    setChosen(null);
    feel('pick');
    wake();
  };
  const undo = () => {
    if (hops.length === 0) return;
    const rest = hops.slice(0, -1);
    let men: Men = v.men[meId]!;
    let foe: Men = v.men[foeId]!;
    for (const h of rest) ({ men, foe } = applyHop(men, foe, h));
    scene.current?.glide(men, foe, ms(HOP * 0.7) / 1000);
    setDraft({ seq: v.seq, hops: rest });
    setChosen(null);
    wake();
  };
  const finish = () => {
    if (!complete || pending) return;
    const seq = v.seq + 1;
    setSent(seq);
    void send({ type: 'play', hops: hops.map(({ from, die }) => ({ from, die })) }).then((ok) => { if (!ok) { setSent(-1); setDraft({ seq: -1, hops: [] }); } });
  };
  const roll = () => { if (!myTurn || v.phase !== 'roll' || pending) return; feel('pick'); void send({ type: 'roll' }); };
  const choose = (p: number | null) => { setChosen(p); if (p !== null) { audio.play('tap', { volume: 0.5 }); feel('tap'); } };
  const tap = (p: number | null) => {
    if (myTurn && v.phase === 'roll') return roll();
    if (!moving) return;
    const way = p === null ? undefined : ways.find((w) => w.to === p);
    if (way) return go(way.hops);
    if (p === null || !own.includes(p)) { if (chosen !== null) choose(null); return; }
    if (options.oneTap) {
      const best = goals(here.men, here.foe, here.left, p)[0];
      if (best) return go(best.hops);
    }
    choose(p === chosen ? null : p);
  };
  const acts = useRef({ tap, choose, go, ways, roll, finish, audio, feel });
  acts.current = { tap, choose, go, ways, roll, finish, audio, feel };

  const mustRoll = myTurn && v.phase === 'roll';
  useEffect(() => {
    scene.current?.offer({ own, chosen, goals: ways.map((w) => w.to), hints: options.hints });
    wake();
  }, [live, own, chosen, ways, options.hints]);
  useEffect(() => {
    if (v.phase !== 'move' || busy) return;
    const left = [...here.left];
    const used = v.dice.map((d) => { const i = left.indexOf(d); if (i < 0) return true; left.splice(i, 1); return false; });
    scene.current?.used(v.turn === meId ? used : [false, false]);
    wake();
  }, [live, here, v, busy, meId]);
  useEffect(() => { scene.current?.view(options.view === 'top'); wake(); }, [live, options.view]);

  const told = useRef(-1);
  useEffect(() => {
    if (!mustRoll || told.current === v.seq) return;
    told.current = v.seq;
    audio.play('turn', { volume: 0.6 });
    feel('tap');
    if (!options.autoRoll || mayDouble(v, me!)) return;
    const id = setTimeout(() => acts.current.roll(), 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per turn
  }, [mustRoll, v.seq]);
  useEffect(() => {
    if (!complete || !options.autoEnd) return;
    const id = setTimeout(() => acts.current.finish(), 700);
    return () => clearTimeout(id);
  }, [complete, options.autoEnd]);

  const shape = `${String(options.table)}|${String(options.board)}|${String(options.men)}|${String(options.dice ?? 'classic')}|${motion}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [table, board, men, dice] = shape.split('|') as [string, string, string, string];
    return buildTavla(renderer, quality, { table, board, men, dice, motion, mine: myInk as 0 | 1 }, {
      tap: (p) => acts.current.tap(p),
      lift: (p) => acts.current.choose(p),
      drop: (from, to) => { const way = acts.current.ways.find((w) => w.to === to); if (to !== null && way) acts.current.go(way.hops); },
      land: (kind, strength) => {
        const a = acts.current;
        if (kind === 'die') return a.feel('tap');
        a.audio.play(kind === 'hit' ? 'capture' : 'checker', { volume: 0.4 + strength * 0.5, rate: 0.93 + Math.random() * 0.14 });
        a.feel(kind === 'hit' ? 'heavy' : 'tap');
      },
    });
  }, [shape, motion, myInk]);

  const offered = v.phase === 'offer' && playing && seated && v.turn !== me && !busy;
  const pause = v.phase === 'break' && !busy;
  const leader = v.points[v.players[0]]! >= v.points[v.players[1]]! ? v.players[0] : v.players[1];
  const title = over ? t('games.results.won', { name: name(leader) }) : pause ? t('arcade.backgammon.gameOver', { game: v.game }) : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = over ? null : pause ? t(v.last!.drop ? 'arcade.backgammon.dropLine' : v.last!.mars ? 'arcade.backgammon.marsLine' : 'arcade.backgammon.winLine', { name: name(v.last!.winner), points: v.last!.points })
    : !options.hints || busy ? null : mustRoll ? t('arcade.backgammon.rollHint') : moving ? t(complete ? 'arcade.backgammon.endHint' : chosen !== null ? 'arcade.backgammon.goHint' : here.men[25]! > 0 ? 'arcade.backgammon.barHint' : 'arcade.backgammon.moveHint') : null;
  const seatLine = (id: string) => {
    const men = id === meId ? here.men : here.foe;
    const parts = [options.pips ? t('arcade.backgammon.pips', { count: pips(men) }) : t('arcade.backgammon.off', { count: men[0]! })];
    if (v.cube && v.cube.value > 1 && v.cube.owner === id) parts.push(`×${v.cube.value}`);
    return parts.join(' · ');
  };
  const total = v.phase === 'break' ? BREAK_MS / 1000 : v.phase === 'move' ? v.seconds : Math.min(20, v.seconds);
  const dice = v.phase === 'move' && !busy ? spread(v.dice) : [];
  const rest = [...here.left];

  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={<TimeRing deadline={session.deadline} offset={offset} total={total} />} />
      <Seats
        me={me} motion={motion}
        seats={[foeId, meId].map((id) => ({
          person: session.players.find((p) => p.id === id)!, color: inks[(id === meId ? myInk : 1 - myInk) as 0 | 1], line: seatLine(id), score: `${v.points[id]}/${v.target}`, active: v.turn === id && !over && v.phase !== 'break', out: !session.active.includes(id),
        }))}
      />
      <View style={styles.notice}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
      <View style={styles.stage}>
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.backgammon.boardLabel')}
          onReady={(s) => { scene.current = s as TavlaScene; setLive((n) => n + 1); }}
        />
        {call ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={1150} still={!motion}>
              <View style={styles.callBox}><Text variant="title" style={{ textAlign: 'center' }}>{call.text}</Text>{call.sub ? <Text variant="caption" tone="secondary">{call.sub}</Text> : null}</View>
            </Pop>
          </View>
        ) : null}
      </View>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
        {offered ? (
          <View style={styles.dice}><Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ textAlign: 'center' }}>{t('arcade.backgammon.doubleAsk', { name: name(v.turn), value: v.cube!.value * 2 })}</Text></View>
        ) : (
          <View style={styles.dice} accessible={dice.length > 0} accessibilityLabel={dice.length > 0 ? t('arcade.backgammon.diceLeft', { dice: here.left.join(', ') }) : undefined}>
            {dice.map((d, i) => { const k = rest.indexOf(d); if (k >= 0) rest.splice(k, 1); return <DieFace key={i} value={d} faded={k < 0} />; })}
          </View>
        )}
        {!seated ? null : (
          <View style={[styles.row, styles.buttons]}>
            {!playing || over ? null : offered ? (
              <>
                <Button flex variant="secondary" loading={pending} label={t('arcade.backgammon.drop')} onPress={() => void send({ type: 'drop' })} />
                <Button flex loading={pending} label={t('arcade.backgammon.take')} onPress={() => void send({ type: 'take' })} />
              </>
            ) : pause ? (
              <Button flex disabled={v.ready.includes(me!)} label={v.ready.includes(me!) ? t('arcade.backgammon.waiting') : t('arcade.backgammon.next')} onPress={() => void send({ type: 'next' })} />
            ) : moving ? (
              <>
                <Button flex variant="secondary" icon="undo" disabled={hops.length === 0} label={t('arcade.backgammon.undo')} onPress={undo} />
                <Button flex icon="check" loading={pending} disabled={!complete} label={t('arcade.backgammon.end')} onPress={finish} />
              </>
            ) : (
              <>
                {mustRoll && mayDouble(v, me!) ? <Button flex variant="secondary" label={t('arcade.backgammon.double', { value: v.cube!.value * 2 })} onPress={() => void send({ type: 'double' })} /> : null}
                <Button flex icon="dice" loading={pending} disabled={!mustRoll} label={mustRoll ? t('arcade.backgammon.roll') : busy ? t('arcade.ludo.moving') : v.phase === 'offer' ? t('arcade.backgammon.asking') : t('arcade.kit.turnOf', { name: name(v.turn) })} onPress={roll} />
              </>
            )}
          </View>
        )}
      </View>
      <View style={{ backgroundColor: colors.background }}>{kit.sheet}</View>
    </View>
  );
}
