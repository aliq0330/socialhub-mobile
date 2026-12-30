import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { MatchFrame } from '../../kit/MatchFrame';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { TimeRing } from '../../kit/TimeRing';
import { useHeld, useWide } from '../../kit/orientation';
import { useScoreHold } from '../../kit/talk/desk';
import { useMatchKit } from '../../kit/useMatchKit';
import { gameName, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { BALLS, FIRE, GAP_MS, spotOf, swings, worth, type HoopsEvent, type View as Match } from './engine/engine';
import { GREEN, fly, type Bang, type Throw } from './engine/physics';
import { hoopsKit } from './kit';
import { BoxScore, JERSEYS } from './view/BoxScore';
import { buildHoops, type HoopsScene } from './view/scene';

const createStyles = (t: Theme) => ({
  over: { position: 'absolute' as const, left: 14, right: 14, top: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 22, paddingVertical: 8, borderRadius: 14, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.88), borderWidth: 2 },
  meter: { position: 'absolute' as const, bottom: 90, width: 30, height: 210, borderRadius: 15, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.72), borderWidth: 1.5, borderColor: withAlpha('#FFFFFF', 0.4) },
  balls: { position: 'absolute' as const, left: 0, right: 0, bottom: 14, flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 8 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center' as const, justifyContent: 'center' as const },
  count: { position: 'absolute' as const, left: 0, right: 0, top: '32%' as const, alignItems: 'center' as const },
  card: { position: 'absolute' as const, left: 12, right: 12, bottom: 18, alignItems: 'center' as const },
});

export function HoopsView({ session, me, playing, offset, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWide(fitting);
  const kit = useMatchKit(hoopsKit, { inline: wide });
  const held = useHeld('hoops', kit.options.hold, fitting);
  const { options, audio, feel, motion } = kit;
  const v = session.view as Match;
  const spot = spotOf(v);
  const moving = swings(v);
  const seat = me ? v.players.indexOf(me) : -1;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<HoopsScene | null>(null);
  /** Which scene is shown: a number, so that a scene made anew (another quality, another board) always gets everything again. */
  const [live, setLive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pull, setPull] = useState<number | null>(null);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string } | null>(null);
  const [tick, setTick] = useState(0);
  const wake = () => stage.current?.wake();
  const now = () => Date.now() - offset - v.begun;

  // My throws of this rack, as the phone knows them: they fly at once and go to the referee as fast as the line allows.
  const rack = useRef<{ index: number; shots: { w: Throw; in: boolean; clean: boolean; points: number; landed: boolean }[]; sent: number; busy: boolean; row: number }>({ index: -1, shots: [], sent: 0, busy: false, row: 0 });
  const [, redraw] = useState(0);
  const refresh = () => redraw((n) => n + 1);
  if (rack.current.index !== v.index) {
    const had = me ? (v.shots[me] ?? []) : [];
    rack.current = { index: v.index, shots: had.map((x) => ({ w: x.throw, in: x.in, clean: x.clean, points: x.points, landed: true })), sent: had.length, busy: false, row: me ? (v.row[me] ?? 0) : 0 };
  }

  const send = async () => {
    const r = rack.current;
    if (r.busy || r.sent >= r.shots.length) return;
    r.busy = true;
    const from = r.sent;
    const batch = r.shots.slice(from).map((x) => ({ side: x.w.side, power: x.w.power, t: x.w.t }));
    const code = await act({ type: 'shoot', from, throws: batch });
    if (rack.current !== r) return;
    r.busy = false;
    if (code && code !== 'duplicate') {
      // Not accepted: those balls come back to the cart, unless the rack is over.
      r.shots = r.shots.slice(0, from);
      setError(gameErrorText(code));
      refresh();
      return;
    }
    r.sent = from + batch.length;
    void send();
  };

  const shoot = (side: number, power: number) => {
    const r = rack.current;
    const s = scene.current;
    const at = Math.round(now());
    const before = r.shots.at(-1)?.w.t ?? -GAP_MS;
    if (!s || !playing || v.phase !== 'play' || r.shots.length >= BALLS || at < 0 || at > v.seconds * 1000) return;
    setError(null);
    const w: Throw = { side, power, t: Math.max(at, before + GAP_MS) };
    const res = fly(spot, w, moving, v.aid);
    const ball = r.shots.length;
    const fire = r.row >= FIRE;
    r.shots.push({ w, in: res.in, clean: res.clean, points: worth(res.in, res.clean, ball === BALLS - 1, fire), landed: false });
    r.row = res.in ? r.row + 1 : 0;
    s.shoot(seat, ball, w, 0, ball === BALLS - 1, fire);
    audio.play('throw', { volume: 0.7, rate: 0.95 + Math.random() * 0.1 });
    feel('tap');
    refresh();
    void send();
  };

  const landed = (who: number, ball: number) => {
    if (who !== seat) return;
    const r = rack.current;
    const x = r.shots[ball];
    if (!x) return;
    x.landed = true;
    refresh();
    if (!x.in) { if (options.haptics) feel('tap'); return; }
    const row = r.shots.slice(0, ball + 1).reduce((a, q) => (q.in ? a + 1 : 0), 0);
    const all = ball === BALLS - 1 && r.shots.every((q) => q.in);
    const gold = ball === BALLS - 1;
    setCall({ k: `${v.index}:${ball}`, text: t('arcade.hoops.plus', { n: x.points }), line: all ? t('arcade.hoops.perfect') : gold ? t('arcade.hoops.gold') : r.row >= FIRE && row >= FIRE ? t('arcade.hoops.fire') : x.clean ? t('arcade.hoops.clean') : undefined, color: gold ? colors.warning : colors.primary });
    feel(x.clean ? 'good' : 'hit');
    if (r.row >= FIRE && row === FIRE) audio.play('fire');
    if (all || gold) audio.play('cheer', { volume: 0.9 });
    scene.current?.cheer(all || gold);
  };

  const seen = useRef(v.log.at(-1)?.seq ?? 0);
  useEffect(() => {
    const s = scene.current;
    if (!s || !live) return;
    for (const e of v.log as HoopsEvent[]) {
      if (e.seq <= seen.current) continue;
      seen.current = e.seq;
      if (e.kind !== 'shot' || !e.shot || e.by === me || !options.rivals) continue;
      const late = Math.max(0, (Date.now() - offset - v.begun - e.shot.throw.t) / 1000);
      // An old throw is only news for the score.
      if (late < 1.4) s.shoot(v.players.indexOf(e.by), e.ball!, e.shot.throw, late > 0.5 ? 0.2 : late, e.ball === BALLS - 1, false);
    }
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- every message once
  }, [v.log, live]);

  // A new rack.
  const built = useRef('');
  const key = `${v.index}:${spot.id}`;
  useEffect(() => {
    const s = scene.current;
    if (!s || !live || built.current === key) return;
    built.current = key;
    s.rack(spot, moving, v.aid);
    setCall(null);
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per rack
  }, [key, live]);

  // Countdown, whistle and buzzer follow the referee's clock.
  const stageNow = useRef('');
  useEffect(() => {
    if (v.phase !== 'play') return;
    const id = setInterval(() => {
      const ms = Date.now() - offset - v.begun;
      const step = ms < 0 ? `c${Math.ceil(-ms / 1000)}` : ms < v.seconds * 1000 ? (ms > v.seconds * 1000 - 3000 ? `e${Math.ceil(v.seconds - ms / 1000)}` : 'on') : 'off';
      const k = `${v.index}${step}`;
      if (stageNow.current === k) return;
      stageNow.current = k;
      if (step[0] === 'c' || step[0] === 'e') audio.play('tick', { volume: 0.7, rate: step[0] === 'e' ? 1.3 : 1 });
      if (step === 'on') audio.play('buzzer', { volume: 0.35, rate: 1.5 });
      if (step === 'off') audio.play('buzzer', { volume: 0.7 });
      setTick((n) => n + 1);
    }, 60);
    return () => clearInterval(id);
  }, [v.phase, v.begun, v.index, v.seconds, offset, audio]);

  const ms = now();
  const running = v.phase === 'play' && ms >= 0 && ms < v.seconds * 1000;
  const mine = rack.current.shots;
  const left = BALLS - mine.length;
  const watching = !playing || seat < 0;
  useEffect(() => { scene.current?.hold(watching ? null : running || (v.phase === 'play' && ms < 0) ? left : 0, rack.current.row >= FIRE); wake(); }, [live, left, running, watching, v.phase, tick, key, ms]);

  const on = useRef({ shoot, landed, audio, feel, options });
  on.current = { shoot, landed, audio, feel, options };
  const clock = useRef({ begun: v.begun, offset });
  clock.current = { begun: v.begun, offset };
  const can = useRef(false);
  can.current = running && !watching;
  const shape = `${String(options.court)}|${String(options.ball)}|${String(options.net)}|${String(options.trail)}|${String(options.guide)}|${motion}`;
  const many = v.players.length;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [court, ball, net, trail, guide] = shape.split('|') as [string, string, string, string, string];
    return buildHoops(renderer, quality, { court, ball, net, motion, trail: trail === 'true', guide: guide === 'true', colors: JERSEYS.slice(0, many), me: seat }, {
      clock: () => Date.now() - clock.current.offset - clock.current.begun,
      power: (p) => setPull(p),
      shoot: (side, power) => { if (can.current) on.current.shoot(side, power); },
      end: (who, b) => on.current.landed(who, b),
      bang: (b: Bang, own) => {
        const { audio: a, feel: f } = on.current;
        const loud = (own ? 1 : 0.3) * Math.min(1, 0.3 + b.speed / 9);
        if (b.kind === 'net') a.play('swish', { volume: own ? 1 : 0.35 });
        else if (b.kind === 'rim') { a.play('rim', { volume: loud, rate: 0.95 + Math.random() * 0.1 }); if (own) f('tap'); }
        else if (b.kind === 'board') a.play('board', { volume: loud });
        else if (own || b.speed > 5) a.play('bounce', { volume: loud * 0.7 });
      },
    });
  }, [shape, motion, many, seat]);

  const over = v.phase === 'done';
  const inAir = mine.some((x) => !x.landed);
  useScoreHold(inAir);
  const showCard = (v.phase === 'card' || over) && !inAir;
  const fanfare = useRef(false);
  useEffect(() => {
    if (!over || !showCard || fanfare.current) return;
    fanfare.current = true;
    const best = Math.max(...v.players.map((p) => v.points[p]!));
    audio.play(!me || v.points[me] === best ? 'win' : 'lose');
    if (me && v.points[me] === best) scene.current?.cheer(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [over, showCard]);

  // Balls still in the air are not in the score yet, so it never tells the end early.
  const unsent = mine.slice(me ? (v.shots[me]?.length ?? 0) : 0).filter((x) => x.landed).reduce((a, x) => a + x.points, 0);
  const known = me ? (v.shots[me]?.length ?? 0) : 0;
  const airKnown = mine.slice(0, known).filter((x) => !x.landed).reduce((a, x) => a + x.points, 0);
  const myPoints = me && seat >= 0 ? v.points[me]! - airKnown + unsent : 0;

  const count = v.phase === 'play' && ms < 0 ? Math.ceil(-ms / 1000) : 0;
  const line = over ? t('arcade.hoops.finished') : moving ? t('arcade.hoops.swinging') : options.hints && running && mine.length === 0 && !watching ? t('arcade.hoops.hint') : t(`arcade.hoops.spots.${spot.id}`);
  const zone = GREEN[v.aid] / 5;

  return (
    <MatchFrame
      wide={wide} sheet={kit.sheet}
      top={<MatchTop title={v.racks === 1 ? gameName('hoops') : t('arcade.hoops.title', { n: v.index + 1, all: v.racks })} line={line} big={options.bigText} side={wide} onLeave={onLeave} onSettings={kit.openSettings} clock={v.phase === 'play' && ms >= 0 ? <TimeRing deadline={new Date(v.begun + v.seconds * 1000).toISOString()} offset={offset} total={v.seconds} /> : undefined} />}
      people={(
        <>
          <Seats
            me={me} motion={motion} side={wide}
            seats={v.players.map((id, i) => ({ person: session.players.find((p) => p.id === id)!, color: JERSEYS[i]!, line: v.gone.includes(id) ? t('arcade.hoops.left') : t('arcade.hoops.thrown', { n: id === me ? mine.length : v.shots[id]!.length, all: BALLS }), score: String(id === me ? myPoints : v.points[id]!), active: v.phase === 'play' && v.row[id]! >= FIRE, out: v.gone.includes(id) }))}
          />
          <View style={{ paddingTop: 4 }}><StageNotice error={error} connection={connection} watching={!playing && !over} /></View>
        </>
      )}
      stage={held ? (
        <Stage3D
          key={shape} ref={stage} build={build} options={options} label={t('arcade.hoops.sceneLabel', { spot: t(`arcade.hoops.spots.${spot.id}`) })}
          onReady={(s) => { scene.current = s as HoopsScene; built.current = ''; setLive((n) => n + 1); }}
        />
      ) : null}
      foot={<View style={{ height: insets.bottom, backgroundColor: colors.background }} />}
    >
      {!watching && v.phase === 'play' ? (
        <View style={[styles.meter, options.meter === 'left' ? { left: 14 } : { right: 14 }]} pointerEvents="none">
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: `${50 - zone / 2}%`, height: `${zone}%`, backgroundColor: withAlpha(colors.success, 0.75) }} />
          {pull !== null ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${pull / 10}%`, backgroundColor: withAlpha('#FFFFFF', 0.45), borderTopWidth: 4, borderColor: Math.abs(pull - 500) < zone * 5 ? colors.success : pull > 500 ? colors.danger : colors.warning }} /> : null}
        </View>
      ) : null}
      {!watching && !showCard ? (
        <View style={styles.balls} pointerEvents="none" accessible accessibilityLabel={t('arcade.hoops.ballsLeft', { n: left })}>
          {Array.from({ length: BALLS }, (_, i) => { const x = mine[i]; const gold = i === BALLS - 1; const done = x?.landed; return <View key={i} style={[styles.dot, { borderColor: gold ? colors.warning : colors.primary, backgroundColor: !x ? (gold ? colors.warning : colors.primary) : done ? (x.in ? colors.success : withAlpha(colors.background, 0.8)) : withAlpha('#FFFFFF', 0.35) }]}>{done ? <Icon name={x.in ? 'checkmark' : 'close'} size={15} color={x.in ? colors.background : colors.textSecondary} /> : null}</View>; })}
        </View>
      ) : null}
      {call ? (
        <View style={styles.over} pointerEvents="none">
          <Pop k={call.k} hold={900} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]}>
              <Text variant="display" style={{ color: call.color }}>{call.text}</Text>
              {call.line ? <Text variant="bodyStrong">{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {count > 0 ? (
        <View style={styles.count} pointerEvents="none">
          <Pop k={`${v.index}-${count}`} still={!motion}><View style={{ alignItems: 'center' }}><Text variant="display" style={{ fontSize: 110, lineHeight: 124, color: colors.primary }}>{count}</Text><Text variant="title">{t(`arcade.hoops.spots.${spot.id}`)}</Text></View></Pop>
        </View>
      ) : null}
      {showCard ? <View style={styles.card}><View style={{ width: '100%', maxWidth: 480 }}><BoxScore v={v} name={name} /></View></View> : null}
    </MatchFrame>
  );
}
