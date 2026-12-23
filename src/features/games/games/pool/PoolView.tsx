import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Icon, Text, type IconName } from '@/shared/components';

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

import { legal, type PoolEvent, type View as Match } from './engine/engine';
import type { Hit } from './engine/physics';
import { poolKit } from './kit';
import { ballInk } from './view/balls';
import { PullBar } from './view/PullBar';
import { buildPool, type PoolScene } from './view/scene';
import { SpinPad, TipBall, type Tip } from './view/SpinPad';
import { Tray } from './view/Tray';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0 },
  trays: { flexDirection: 'row' as const, gap: 12, paddingHorizontal: 18, paddingTop: 6, minHeight: 21 },
  pull: { position: 'absolute' as const, left: 8, top: '14%' as const, bottom: '14%' as const, width: 46 },
  tools: { position: 'absolute' as const, right: 8, top: 0, bottom: 0, justifyContent: 'center' as const, gap: 10 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.surface, 0.86), borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.2) },
  veil: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.45) },
  foot: { paddingHorizontal: 12, paddingTop: 8, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const, minHeight: 34 },
  call: { position: 'absolute' as const, left: 60, right: 60, top: '20%' as const, alignItems: 'center' as const },
  callBox: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999, borderWidth: 3, backgroundColor: withAlpha(t.colors.background, 0.92) },
});

const AIM = { fine: 0.45, normal: 1, fast: 1.7 } as const;
const SOLID = [1, 2, 3, 4, 5, 6, 7];
const STRIPE = [9, 10, 11, 12, 13, 14, 15];

function Round({ icon, label, onPress, children }: { icon?: IconName; label: string; onPress: () => void; children?: React.ReactNode }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.round, { opacity: pressed ? 0.7 : 1 }]}>
      {children ?? (icon ? <Icon name={icon} size={22} color={colors.text} /> : null)}
    </Pressable>
  );
}

export function PoolView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(poolKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = session.phase === 'done';
  const rate = 1000 / ms(1000);

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<PoolScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip>({ side: 0, top: 0 });
  const [pad, setPad] = useState(false);
  const [near, setNear] = useState(options.view === 'cue');
  const [rolling, setRolling] = useState(false);
  const [power, setPower] = useState(0);
  const [call, setCall] = useState<{ k: number; text: string; color: string } | null>(null);
  /** My own stroke is on the screen before the referee has answered: the same balls, the same physics. */
  const early = useRef<number | null>(null);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  const wake = () => stage.current?.wake();
  const say = (k: number, text: string, color: string) => setCall({ k, text, color });

  const { now, pending: coming } = usePlayback(v.log, (e: PoolEvent) => {
    if (e.kind === 'shot') return Math.max(60, ((e.time ?? 0) / rate) * 1000 + 420 - (early.current === null || e.by !== me ? 0 : Date.now() - early.current));
    if (e.kind === 'rack') return ms(700);
    return e.kind === 'frame' ? ms(1600) : ms(900);
  }, (e) => {
    const mine = e.by === me;
    if (e.kind === 'shot') {
      if (!(mine && early.current !== null) && e.before && e.shot) { scene.current?.shoot(e.before, e.shot, rate); if (scene.current) setRolling(true); }
    } else if (e.kind === 'rack') {
      scene.current?.sync(v.layout);
      audio.play('click', { volume: 0.7 });
      if (v.target > 1) say(e.seq, t('arcade.pool.frame', { n: v.frame }), colors.primary);
    } else if (e.kind === 'foul' || e.kind === 'time') {
      say(e.seq, t(`arcade.pool.foul.${e.foul ?? 'none'}`), colors.danger);
      audio.play('bad', { volume: 0.8 });
      if (mine) feel('bad');
    } else if (e.kind === 'groups') {
      say(e.seq, t(mine === (e.group === 'solid') ? 'arcade.pool.youSolid' : 'arcade.pool.youStripe'), colors.warning);
      audio.play('good');
    } else if (e.kind === 'frame') {
      say(e.seq, e.why === 'early' ? t(mine ? 'arcade.pool.earlyFoe' : 'arcade.pool.earlyYou') : t(mine ? 'arcade.pool.frameYou' : 'arcade.pool.frameFoe', { name: name(e.by) }), mine ? colors.success : colors.danger);
      audio.play(mine || !me ? 'win' : 'lose');
      feel(mine ? 'good' : 'bad');
      if (mine || !me) scene.current?.celebrate();
    }
    wake();
  }, (e) => {
    if (e.kind === 'shot') {
      if (e.by === me) early.current = null;
      if ((e.sunk?.filter((b) => b > 0).length ?? 0) > 0 && !e.foul) { audio.play('good', { volume: 0.6 }); if (e.by === me) feel('good'); }
    }
  });
  const busy = now !== null || coming.length > 0 || rolling;

  // The picture always ends where the referee says.
  useEffect(() => {
    if (!live || busy) return;
    scene.current?.sync(v.layout);
    stage.current?.wake();
  }, [live, busy, v]);

  const myTurn = playing && v.turn === me && !busy && !over && live > 0 && !pending && (v.phase === 'break' || v.phase === 'play');
  const targets = useMemo(() => (me && v.players.includes(me) ? legal(v, me) : []), [v, me]);
  const calling = myTurn && v.call && v.mode === 'eight' && targets.length === 1 && targets[0] === 8;
  useEffect(() => {
    const s = scene.current;
    if (!s || !live) return;
    s.ready(myTurn, v.hand, v.phase === 'break', options.hints && v.phase !== 'break' ? targets : []);
    s.call(calling);
    if (myTurn) {
      setTip({ side: 0, top: 0 });
      s.tip(0, 0);
      setPower(0);
      const c = v.layout[0];
      const first = [...targets].sort((a, b) => dist(v, a, c) - dist(v, b, c))[0];
      if (first !== undefined) s.aimAt(first);
      audio.play('turn', { volume: 0.7 });
      feel('tap');
    }
    stage.current?.wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for every new turn
  }, [live, myTurn, v.seq]);
  useEffect(() => { setNear(options.view === 'cue'); }, [options.view]);
  useEffect(() => { scene.current?.look(near); stage.current?.wake(); }, [near, live]);
  useEffect(() => { if (!myTurn) setPad(false); }, [myTurn]);

  const shoot = async (p: number) => {
    const s = scene.current;
    if (!s || !myTurn || p < 1) { s?.pull(0); wake(); return; }
    setError(null);
    const a = s.aimed();
    const shot = { angle: a.angle, power: Math.min(100, Math.round(p)), side: tip.side, top: tip.top };
    const before = v.layout.map((q, i) => (i === 0 && v.hand ? ([a.x / 1e5, a.z / 1e5] as [number, number]) : q));
    early.current = Date.now();
    setRolling(true);
    s.shoot(before, shot, rate);
    wake();
    const code = await act({ type: 'shoot', ...shot, ...(v.hand ? { x: a.x, z: a.z } : {}), ...(calling ? { pocket: a.pocket } : {}) });
    if (code && code !== 'duplicate') { early.current = null; setError(gameErrorText(code)); audio.play('bad'); feel('bad'); }
  };
  const letGo = (p: number) => {
    if (options.shoot === 'button') { setPower(p); scene.current?.pull(p); wake(); return; }
    if (p === 0) { scene.current?.pull(0); wake(); return; }
    void shoot(p);
  };

  const heard = useRef({ audio, feel });
  heard.current = { audio, feel };
  const shape = `${String(options.cloth)}|${String(options.wood)}|${String(options.cue)}|${String(options.aim)}|${v.guide}|${motion}`;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [cloth, wood, cue, aim, guide] = shape.split('|') as [string, string, string, keyof typeof AIM, string];
    let last = 0;
    return buildPool(renderer, quality, { cloth, wood, cue, guide, motion, aim: AIM[aim] ?? 1 }, {
      strike: (p) => { heard.current.audio.play('cue', { volume: 0.45 + p * 0.55, rate: 0.95 + p * 0.15 }); heard.current.feel(p > 0.6 ? 'heavy' : 'hit'); },
      hit: (h: Hit) => {
        const k = heard.current;
        if (h.kind === 'pocket') { k.audio.play('pot'); k.feel('hit'); return; }
        // A break is dozens of knocks at once: the loud ones and not more than one in 28 ms.
        const at = Date.now();
        const loud = Math.min(1, h.speed / 4);
        if (loud < 0.03 || (at - last < 28 && loud < 0.5)) return;
        last = at;
        k.audio.play(h.kind === 'ball' ? 'click' : 'rail', { volume: 0.18 + loud * 0.82, rate: 0.92 + Math.random() * 0.16 });
      },
      moved: () => heard.current.feel('pick'),
      done: () => setRolling(false),
    });
  }, [shape, motion]);

  const winner = over ? v.players.reduce((a, b) => (session.scores?.[b] ?? v.wins[b] ?? 0) > (session.scores?.[a] ?? v.wins[a] ?? 0) ? b : a) : null;
  const title = over ? t('games.results.won', { name: name(winner!) }) : v.phase === 'rack' ? t('arcade.pool.racking') : v.turn === me ? t('games.play.yourTurn') : t('arcade.kit.turnOf', { name: name(v.turn) });
  const line = !options.hints || !myTurn ? null : calling ? t('arcade.pool.callHint') : v.hand ? t(v.phase === 'break' ? 'arcade.pool.breakHint' : 'arcade.pool.handHint') : v.mode === 'nine' ? t('arcade.pool.nineHint', { ball: targets[0] ?? 9 }) : t('arcade.pool.aimHint');
  const [a, b] = v.players as [string, string];
  const tray = (p: string) => (v.groups ? [...(v.groups[p] === 'solid' ? SOLID : STRIPE), 8] : []);
  const about = (p: string) => (v.mode === 'nine' || !v.groups ? t('arcade.pool.wins', { n: v.wins[p]!, all: v.target }) : t(v.groups[p] === 'solid' ? 'arcade.pool.solid' : 'arcade.pool.stripe'));

  return (
    <View style={styles.root}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={<TimeRing deadline={busy ? null : session.deadline} offset={offset} total={v.seconds} />} />
      <Seats
        me={me} motion={motion}
        seats={v.players.map((id, i) => ({ person: session.players.find((p) => p.id === id)!, color: v.groups ? ballInk(v.groups[id] === 'solid' ? 1 : 10) : i === 0 ? colors.primary : colors.warning, line: about(id), score: v.target > 1 || v.mode === 'nine' ? String(v.wins[id]) : undefined, active: v.turn === id && !over, out: v.gone.includes(id) }))}
      />
      <View style={styles.trays}>
        {v.mode === 'nine' ? <Tray balls={[1, 2, 3, 4, 5, 6, 7, 8, 9]} layout={v.layout} align="center" /> : v.groups ? (<><Tray balls={tray(a)} layout={v.layout} align="left" /><Tray balls={tray(b)} layout={v.layout} align="right" /></>) : <Tray balls={[...SOLID, 8, ...STRIPE]} layout={v.layout} align="center" />}
      </View>
      <View style={{ paddingTop: 4 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
      <View style={styles.stage}>
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.pool.tableLabel')}
          onReady={(s) => { scene.current = s as PoolScene; setRolling(false); setLive((n) => n + 1); }}
        />
        {playing && !over ? (
          <>
            <View style={styles.pull}><PullBar on={myTurn} onPull={(p) => { scene.current?.pull(p); wake(); }} onLet={letGo} /></View>
            <View style={styles.tools} pointerEvents="box-none">
              <Round label={t('arcade.pool.spin')} onPress={() => { audio.play('chalk', { volume: 0.6 }); setPad(true); }}><TipBall tip={tip} size={34} /></Round>
              <Round icon="chevron-back" label={t('arcade.pool.left')} onPress={() => { scene.current?.nudge(-0.0035); feel('pick'); wake(); }} />
              <Round icon="chevron-forward" label={t('arcade.pool.right')} onPress={() => { scene.current?.nudge(0.0035); feel('pick'); wake(); }} />
              <Round icon={near ? 'grid' : 'eye'} label={t(near ? 'arcade.pool.fromTop' : 'arcade.pool.fromCue')} onPress={() => { audio.play('tap'); setNear(!near); }} />
            </View>
          </>
        ) : null}
        {call ? (
          <View style={styles.call} pointerEvents="none">
            <Pop k={call.k} hold={1300} still={!motion}><View style={[styles.callBox, { borderColor: call.color }]}><Text variant="heading" style={{ textAlign: 'center' }}>{call.text}</Text></View></Pop>
          </View>
        ) : null}
        {pad && myTurn ? <Pressable style={styles.veil} accessible={false} onPress={() => setPad(false)}><Pressable accessible={false}><SpinPad tip={tip} onChange={(n) => { setTip(n); scene.current?.tip(n.side, n.top); wake(); }} onClose={() => setPad(false)} /></Pressable></Pressable> : null}
      </View>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 8 }]}>
        {options.shoot === 'button' && playing && !over ? <Button icon="play" label={t('arcade.pool.strike')} disabled={!myTurn || power < 1} loading={pending} onPress={() => void shoot(power)} /> : null}
      </View>
      <View style={{ backgroundColor: colors.background }}>{kit.sheet}</View>
    </View>
  );
}

const dist = (v: Match, ball: number, c: Match['layout'][number] | undefined): number => { const p = v.layout[ball]; return p && c ? Math.hypot(p[0] - c[0], p[1] - c[1]) : 9; };
