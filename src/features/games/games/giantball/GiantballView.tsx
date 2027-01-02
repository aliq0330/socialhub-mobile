import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';
import { useTryingSlot } from '@/features/rewards';
import { Icon, Text } from '@/shared/components';

import { DeskButtons } from '../../kit/talk/DeskButtons';
import { StageClose } from '../../components/StageClose';
import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { HoldButton } from '../../kit/arena/HoldButton';
import { KeySpot, StickSpot } from '../../kit/arena/KeySpot';
import { Beat, Live, LiveHint, PartyWait, quiet, type Quiet } from '../../kit/arena/Live';
import { useKeyPlaces } from '../../kit/arena/useKeyPlaces';
import type { ArenaView } from '../../kit/arena/referee';
import { useParty } from '../../kit/arena/useParty';
import { useTurned } from '../../kit/orientation';
import { Pop } from '../../kit/Pop';
import { pressed, pushed, type CoachStep } from '../../kit/arena/coach';
import { NameTags, useNameTags } from '../../kit/arena/NameTags';
import { useCoach } from '../../kit/arena/useCoach';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useOptionsRead } from '../../kit/useGameOptions';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { BTN } from './engine/body';
import { SEATS, giantballSim } from './engine/sim';
import { HOOK_IDS, PLACE_IDS, placeIn } from './engine/places';
import { giantballKit } from './kit';
import { giantballKeys } from './keys';
import { BALLS, BOOMS, CLAWS, GLIDERS, ROPES, SKIES, TEAMS, TEAM_INK, pick } from './skins';
import { clockText, digest, type GiantballHud } from './view/hud';
import { HookPick } from './view/HookPick';
import { buildGiantball, type Moment } from './view/scene';
import { useControls } from './view/useControls';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  bar: { position: 'absolute' as const, left: 0, right: 0, top: 0, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.7) },
  board: { flexDirection: 'row' as const, alignItems: 'stretch' as const, height: 48, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.88) },
  side: { minWidth: 58, paddingHorizontal: 12, alignItems: 'center' as const, justifyContent: 'center' as const },
  mine: { position: 'absolute' as const, bottom: 4, left: 14, right: 14, height: 3, borderRadius: 2, backgroundColor: t.colors.text },
  figure: { fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums' as const] },
  time: { minWidth: 82, paddingHorizontal: 10, alignItems: 'center' as const, justifyContent: 'center' as const },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 26, paddingVertical: 8, borderRadius: 18, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3, maxWidth: 520 },
  center: { textAlign: 'center' as const },
  finder: { position: 'absolute' as const, left: 0, top: 0, width: 58, height: 58, marginLeft: -29, marginTop: -29, alignItems: 'center' as const, justifyContent: 'center' as const },
  finderDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.85), borderWidth: 2.5, borderColor: t.colors.primary },
  needle: { position: 'absolute' as const, width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 11, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: t.colors.primary, top: -4 },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingVertical: 8 },
  cell: { width: 44, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dot: { width: 14, height: 14, borderRadius: 7 },
});

/** What the first match teaches. */
const COACH: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1200 }, { key: 'jump', done: pressed(4, BTN.jump) }, { key: 'swing', done: (i) => (i[4]! & BTN.swing) !== 0, hold: 500 }, { key: 'shoot', done: pressed(4, BTN.kick) }];

/** Names of the players the computer plays. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;

/** Lines from the edges of the picture towards its middle: speed. */
const RUSH = Array.from({ length: 34 }, (_, i) => {
  const a = (i / 34) * Math.PI * 2 + Math.sin(i * 5.1) * 0.07; const w = 0.006 + 0.007 * Math.abs(Math.sin(i * 2.7)); const near = 74 + 16 * Math.abs(Math.sin(i * 3.9));
  const p = (r: number, b: number) => `${(Math.sin(b) * r).toFixed(1)} ${(Math.cos(b) * r).toFixed(1)}`;
  return `M${p(near, a)}L${p(150, a - w)}L${p(150, a + w)}Z`; // i18n-ignore: a path
}).join('');

/** At the edge of the picture: where the ball is when it is out of sight. */
function Finder({ ball, w, h, top }: { ball: SharedValue<number[]>; w: number; h: number; top: number }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const at = useAnimatedStyle(() => {
    const p = ball.value; const on = p[2] === 0; const a = p[3] ?? 0;
    const [s, c] = [Math.sin(a), -Math.cos(a)];
    const k = Math.min((w / 2 - 74) / Math.max(0.001, Math.abs(s)), (h / 2 - 54) / Math.max(0.001, Math.abs(c)));
    return { opacity: on ? 1 : 0, transform: [{ translateX: w / 2 + s * k }, { translateY: Math.max(top, h / 2 + c * k) }] };
  });
  const needle = useAnimatedStyle(() => ({ transform: [{ rotate: `${ball.value[3] ?? 0}rad` }] }));
  return (
    <Animated.View style={[styles.finder, at]} pointerEvents="none">
      <Animated.View style={[styles.finder, { marginLeft: 0, marginTop: 0 }, needle]}><View style={styles.needle} /></Animated.View>
      <View style={styles.finderDot}><Icon name="football" size={22} color={colors.primary} /></View>
    </Animated.View>
  );
}

/** The avatar of every seat; seats without a person get a look of their own. `null` = still asking. */
function useCrew(ids: readonly (string | null)[], seats: number): AvatarCreatorConfig[] | null {
  const q = [
    useCreatorAvatarOf(ids[0] ?? null), useCreatorAvatarOf(ids[1] ?? null), useCreatorAvatarOf(ids[2] ?? null), useCreatorAvatarOf(ids[3] ?? null),
    useCreatorAvatarOf(ids[4] ?? null), useCreatorAvatarOf(ids[5] ?? null), useCreatorAvatarOf(ids[6] ?? null), useCreatorAvatarOf(ids[7] ?? null),
  ];
  const waiting = q.some((r, i) => i < seats && ids[i] && r.isLoading);
  // nobody waits longer than this for a picture of somebody else
  const [late, setLate] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLate(true), 4000); return () => clearTimeout(id); }, []);
  const fixed = useRef<AvatarCreatorConfig[] | null>(null);
  if (!fixed.current && (!waiting || late)) fixed.current = Array.from({ length: seats }, (_, i) => q[i]?.data?.config ?? crewCreatorConfig(i));
  return fixed.current;
}

/** What the view itself follows; everything else has a part of its own (`kit/arena/Live.tsx`). */
const QUIET = ['ph', 'gold', 'score', 'team'] as const;
const coarse = quiet<GiantballHud>(QUIET);

export function GiantballView({ snapshot: given, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // the store's fitting room gives the game only a part of the screen
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const wide = win.width > win.height;
  const kit = useMatchKit(giantballKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // The match begins on its side; the picture is built once the phone has turned.
  const read = useOptionsRead('giantball');
  const turned = useTurned(!read ? null : options.hold === 'wide' && !fitting);
  // the place of this match: what the room chose, or drawn from the number of the match (against the computer: from a number of our own)
  const solo = useRef(`solo-${Date.now()}`);
  const local = session.id === 'local';
  const place = useMemo(() => (fitting ? 0 : placeIn({ ...given.room.settings, match: local ? solo.current : session.id })), [fitting, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- a match never changes its place
  const snapshot = useMemo<RoomSnapshot>(() => (local ? { ...given, room: { ...given.room, settings: { ...given.room.settings, map: PLACE_IDS[place]! } } } : given), [given, local, place]);
  const { hud, frame, store } = useParty(giantballSim, { snapshot, session, playing, act }, '', digest, coarse);
  // what is tried on in the store is shown from near: wings open, the rope out, a goal every few seconds
  const trying = useTryingSlot('giantball');
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.giantball.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g: Quiet<GiantballHud, typeof QUIET> | null = hud.game;
  const over = hud.result;
  const controls = useControls(seat !== -1 && hud.status === 'play', options.follow !== 'free', options.turn === 'slow' ? 0.65 : options.turn === 'fast' ? 1.5 : 1, HOOK_IDS.indexOf(options.hook as (typeof HOOK_IDS)[number]));
  const crew = useCrew(useMemo(() => Array.from({ length: SEATS }, (_, i) => session.players[i]?.id ?? null), [session.players]), SEATS);

  const coach = useCoach('giantball', session.id === 'local' && !fitting && hud.game?.ph === 'play' && options.hints, COACH, insets.top + 130);
  const stage = useRef<StageHandle | null>(null);
  const tags = useMemo(() => Array.from({ length: SEATS }, (_, i) => (!g ? null : { text: name(i), color: i === seat ? colors.text : TEAM_INK[g.team[i] ?? 0]! })), [name, seat, colors, g?.team]);
  const names = useNameTags(tags, { w: win.width, h: win.height, top: insets.top + 50, first: seat });
  const ball = useSharedValue<number[]>([0, 0, 1, 0, 0]);
  const rush = useSharedValue(0);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const steps = useRef(0);

  const own = seat !== -1 && g !== null;
  const team = own ? g.team[seat] ?? 0 : 0;
  const ph = g?.ph;

  const moment = ({ v, fresh, tags, ball: b, speed }: Moment) => {
    names.put(tags);
    ball.value = b;
    rush.value = motion ? Math.max(0, Math.min(1, (speed - 19) / 16)) : 0;
    const o = v.own;
    const near = (x: number, y: number, z: number, far = 50) => (o ? Math.max(0.06, 1 - Math.hypot(x - o.x, y - o.y, z - o.z) / far) : 0.5);
    for (const [k, kind, who, x, y, z, n] of fresh) {
      const mine = who === v.me && who !== -1;
      const loud = mine ? 1 : near(x, y, z);
      if (kind === 'shot') { audio.play('bigkick', { volume: Math.max(0.25, loud), rate: 0.94 + Math.random() * 0.12 }); if (v.ball.hot > 0) audio.play('fire', { volume: loud }); if (mine) feel('heavy'); }
      else if (kind === 'bounce') { if (n > 4) audio.play('thump', { volume: Math.min(1, n / 26) * Math.max(0.2, near(x, y, z, 75)), rate: 0.9 + Math.random() * 0.15 }); }
      else if (kind === 'post') { audio.play('bar', { volume: Math.max(0.3, near(x, y, z, 90)), rate: 0.75 }); feel('hit'); }
      else if (kind === 'crash') audio.play('crash', { volume: Math.min(1, n / 26) * near(x, y, z, 70), rate: 0.9 + Math.random() * 0.2 });
      else if (kind === 'charge') { audio.play('whoosh', { volume: 0.7 * loud, rate: 1.1 }); if (mine) feel('tap'); }
      else if (kind === 'hook') { audio.play('grapple', { volume: 0.55 * loud, rate: n === 2 ? 0.85 : 1.05 }); if (mine) feel('pick'); }
      else if (kind === 'jump') { if (loud > 0.4) audio.play('jump', { volume: 0.3 * loud, rate: n === 2 ? 1.2 : 1 }); }
      else if (kind === 'land') { if (mine) { audio.play('thump', { volume: 0.4, rate: 1.4 }); feel('tap'); } }
      else if (kind === 'flat' || kind === 'down') { audio.play('tackle', { volume: loud }); if (mine) { feel('heavy'); setCall({ k: `d${k}`, text: t('arcade.giantball.flat'), color: colors.warning, hold: 900 }); } }
      else if (kind === 'tackle') { audio.play('tackle', { volume: n === v.me ? 1 : loud }); if (mine || n === v.me) feel('heavy'); if (n === v.me) setCall({ k: `d${k}`, text: t('arcade.giantball.flat'), color: colors.warning, hold: 900 }); }
      else if (kind === 'save') { audio.play('glove', { volume: mine ? 1 : 0.4 }); if (mine) { feel('good'); setCall({ k: `s${k}`, text: t('arcade.giantball.saved'), color: colors.success, hold: 1200 }); } }
      else if (kind === 'orb') { audio.play('power', { volume: loud }); if (mine) { feel('good'); setCall({ k: `o${k}`, text: t('arcade.giantball.fire'), line: t('arcade.giantball.fireLine'), color: colors.warning, hold: 1500 }); } }
      else if (kind === 'go') { audio.play('whistle', { volume: 0.7 }); setCall({ k: `g${k}`, text: t('arcade.giantball.go'), color: colors.primary, hold: 700 }); }
      else if (kind === 'golden') { audio.play('horn'); setCall({ k: `n${k}`, text: t('arcade.arena.goldenTitle'), line: t('arcade.giantball.goldenLine'), color: colors.warning, hold: 2400 }); }
      else if (kind === 'puff') audio.play('crash', { volume: 0.5 * Math.max(0.3, near(x, y, z, 75)), rate: 0.7 });
      else if (kind === 'giant') { audio.play('power', { volume: Math.max(0.35, near(x, y, z, 75)), rate: 0.8 }); if (v.me === -1 || v.team[v.me] === n) { if (o?.rope === 2) feel('good'); setCall({ k: `p${k}`, text: t('arcade.giantball.giant'), color: TEAMS[n]!, hold: 1100 }); } }
      else if (kind === 'crane') { audio.play('tick', { volume: 0.9, rate: 0.7 }); audio.play('horn', { volume: 0.25, rate: 0.8 }); setCall({ k: `c${k}`, text: t('arcade.giantball.crane'), line: t('arcade.giantball.craneLine'), color: colors.warning, hold: 1900 }); }
      else if (kind === 'grab') audio.play('bar', { volume: 0.7, rate: 0.6 });
      else if (kind === 'goal') {
        const good = v.me === -1 || v.team[v.me] === n;
        audio.play('boom'); audio.play(good ? 'roar' : 'cheer', { volume: good ? 1 : 0.45 }); audio.play('horn', { volume: 0.6 });
        feel(good ? 'good' : 'bad');
        setCall({ k: `g${k}`, text: t('arcade.giantball.goal'), line: who === -1 ? t(n === 0 ? 'arcade.giantball.red' : 'arcade.giantball.blue') : name(who), color: TEAMS[n]!, hold: 2600 });
      }
    }
    if (o && o.g && v.ph === 'play' && Math.hypot(o.vx, o.vz) > 6) { if (v.k < steps.current) steps.current = v.k; if (v.k - steps.current >= 8) { steps.current = v.k; audio.play('footstep', { volume: 0.18, rate: 0.95 + Math.random() * 0.15 }); } }
  };
  const now = useRef({ frame, moment, read: controls.read });
  now.current = { frame, moment, read: () => coach.see(controls.read()) };

  const count = (h: GiantballHud): number => (h.ph === 'count' ? h.t : 0);
  const ended = ph === 'end' || ph === 'over';
  const won = !g || g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1;
  useEffect(() => {
    if (!ended) return;
    const good = won !== -1 && (seat === -1 || team === won);
    audio.play(good ? 'win' : won === -1 ? 'cheer' : 'lose');
    feel(good ? 'good' : 'hit');
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps -- once at the end

  const shape = [options.guide, options.trails, options.shake, options.ball ?? 'classic', options.rope ?? 'team', options.glider ?? 'team', options.sky ?? 'night', options.boom ?? 'team', options.claw ?? 'claw', place, motion, crew !== null, trying ?? ''].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number; ultra?: boolean }): Promise<StageScene> => {
    const [guide, trails, shake, skin, rope, glider, sky, boom, claw, at, , , tried] = shape.split('|');
    return buildGiantball(renderer, quality, {
      ball: pick(BALLS, skin), rope: pick(ROPES, rope), glider: pick(GLIDERS, glider), sky: pick(SKIES, sky), boom: pick(BOOMS, boom), claw: pick(CLAWS, claw), place: Number(at),
      guide: guide === 'true', trails: trails === 'true', shake: shake === 'true', motion, crew: crew ?? [], mine: seat, show: tried ? (tried as 'ball') : null,
    }, controls.look, { frame: (dt, input) => now.current.frame(dt, input), input: () => now.current.read(), moment: (m) => now.current.moment(m) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the avatars are fixed once they are known (`shape`)
  }, [shape, motion]);

  /* ---- looking around: a finger anywhere that is not on a button */
  const from = useRef({ x: 0, y: 0 });
  const gaze = usePanGesture({
    runOnJS: true, minDistance: 0, averageTouches: false, shouldCancelWhenOutside: false,
    onBegin: (e) => { from.current = { x: e.x, y: e.y }; },
    onUpdate: (e) => { controls.drag(e.x - from.current.x, e.y - from.current.y); from.current = { x: e.x, y: e.y }; },
  });

  const desk = useKeyPlaces('giantball', giantballKeys, win, insets, options);
  const u = desk.ground.u;
  const bottom = Math.max(insets.bottom, 10) + 8;
  const side = Math.max(insets.left, insets.right, 14);
  const top = wide ? (fitting ? Math.max(insets.top, 6) : 8) : insets.top + 6;
  const press = (bit: number) => (down: boolean) => controls.press(bit, down);
  const plays = own && !over && !ended && !trying;
  /** Before the whistle one chooses a hook: the keys and the names come with the kick-off. */
  const choosing = (ph === 'intro' || ph === 'count') && own && !trying;
  const title = won === -1 ? t('games.results.draw') : seat === -1 ? t(won === 0 ? 'arcade.giantball.redWon' : 'arcade.giantball.blueWon') : t(team === won ? 'games.results.youWon' : 'arcade.giantball.lost');
  const hint = (g: GiantballHud): string | null => !options.hints || !plays || g.ph !== 'play' ? null : g.pow > 0 ? t('arcade.giantball.hintFire', { count: g.pow }) : g.near ? t('arcade.giantball.hintShoot') : g.way === 2 ? t('arcade.giantball.hintSwing') : g.way === 1 ? t('arcade.giantball.hintAir') : g.way === 3 ? t('arcade.giantball.hintPull') : t('arcade.giantball.hint');
  const speedLines = useAnimatedStyle(() => ({ opacity: rush.value }));

  const buttons = plays ? (
    <>
      <KeySpot at={desk.at.pull}><Live store={store} keys={['way']}>{(g) => <HoldButton icon="magnet" label={t('arcade.giantball.pull')} name={t('arcade.giantball.pullName')} size={desk.at.pull!} color={g.way === 3 ? colors.primary : colors.surfaceRaised} ink={g.way === 3 ? colors.onPrimary : colors.text} onChange={press(BTN.pull)} />}</Live></KeySpot>
      <KeySpot at={desk.at.shoot}><Live store={store} keys={['near', 'cd', 'pow']}>{(g) => <HoldButton icon="flash" label={t('arcade.giantball.shoot')} name={t('arcade.giantball.shootName')} size={desk.at.shoot!} color={g.near && g.cd === 8 ? (g.pow > 0 ? colors.warning : TEAM_INK[team]) : colors.surfaceRaised} ink={g.near && g.cd === 8 ? colors.background : colors.text} fill={g.cd < 8 ? g.cd / 8 : undefined} dim={g.cd < 8} onChange={press(BTN.kick)} />}</Live></KeySpot>
      <KeySpot at={desk.at.swing}><Live store={store} keys={['way']}>{(g) => <HoldButton icon="git-commit" label={t('arcade.giantball.swing')} name={t('arcade.giantball.swingName')} size={desk.at.swing!} color={g.way === 2 ? colors.primary : colors.surfaceRaised} ink={g.way === 2 ? colors.onPrimary : colors.text} onChange={press(BTN.swing)} />}</Live></KeySpot>
      <KeySpot at={desk.at.jump}><Live store={store} keys={['way']}>{(g) => <HoldButton icon="arrow-up" label={t(g.way === 1 ? 'arcade.giantball.glide' : 'arcade.giantball.jump')} name={t('arcade.giantball.jumpName')} size={desk.at.jump!} color={colors.surfaceRaised} ink={colors.text} onChange={press(BTN.jump)} />}</Live></KeySpot>
    </>
  ) : null;

  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSpace((s) => (s?.width === width && s.height === height ? s : { width, height })); }}>
      {fitting ? null : <StatusBar hidden={wide} />}
      <View style={styles.fill}>
        {crew && read && turned ? <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.giantball.sceneLabel', { a: hud.game?.score[0] ?? 0, b: hud.game?.score[1] ?? 0 })} onReady={() => stage.current?.wake()} lively /> : null}
      </View>
      <Animated.View style={[styles.fill, speedLines]} pointerEvents="none"><Svg width="100%" height="100%" viewBox="-100 -100 200 200" preserveAspectRatio="none"><Path d={RUSH} fill={withAlpha(colors.text, 0.3)} /></Svg></Animated.View>
      {plays ? <GestureDetector gesture={gaze}><View style={styles.fill} collapsable={false} accessibilityLabel={t('arcade.giantball.lookName')} /></GestureDetector> : null}
      {options.names && g && !trying && !choosing ? <NameTags tags={tags} places={names.places} w={win.width} h={win.height} /> : null}
      {plays ? <Finder ball={ball} w={win.width} h={win.height} top={top + 78} /> : null}

      {plays && !choosing ? (
        <View style={styles.fill} pointerEvents="box-none">
          <StickSpot desk={desk} fixed={options.stick === 'fixed'} label={t('arcade.giantball.walk')} onChange={controls.stick} />
          {buttons}
        </View>
      ) : null}

      <View style={[styles.bar, { paddingTop: top, paddingHorizontal: side }]} pointerEvents="box-none">
        <StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.background, 0.7)} />
        {g && !trying ? (
          <View style={styles.board} pointerEvents="none">
            {[0, 1].flatMap((n) => {
              const box = <View key={n} accessible accessibilityLabel={`${t(n === 0 ? 'arcade.giantball.red' : 'arcade.giantball.blue')} ${g.score[n]}`} style={[styles.side, { backgroundColor: withAlpha(TEAMS[n]!, 0.42) }]}><Text variant="title" style={styles.figure}>{g.score[n]}</Text>{own && team === n ? <View style={styles.mine} /> : null}</View>;
              return n === 0 ? [box, <View key="t" style={styles.time}><Live store={store} keys={['left', 'gold']}>{(g) => <Text accessibilityLabel={g.gold ? undefined : t('games.play.timeLeft', { count: g.left })} variant={g.gold ? 'captionStrong' : 'heading'} style={{ color: g.gold ? colors.warning : g.left <= 10 ? colors.danger : colors.text, fontVariant: ['tabular-nums'] }}>{g.gold ? t('arcade.arena.golden') : clockText(g.left)}</Text>}</Live></View>] : [box];
            })}
          </View>
        ) : <View />}
        <View>
          <View style={[{ position: 'absolute' }, wide ? { right: 52, top: 0 } : { right: 0, top: 52 }]}><DeskButtons size={46} background={withAlpha(colors.background, 0.7)} column={!wide} /></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={kit.openSettings} style={({ pressed }) => [styles.round, { opacity: pressed ? 0.75 : 1 }]}><Icon name="gear" size={21} color={colors.text} /></Pressable>
        </View>
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, top: top + 54, alignItems: 'center', gap: 6 }} pointerEvents="none">
        <StageNotice error={null} connection={connection} watching={!playing && !over} />
      </View>
      <LiveHint store={store} text={hint} show={coach.show} big={options.bigText} />
      {trying ? null : <PartyWait store={store} hud={hud} count={count} other={t('arcade.giantball.others')} motion={motion} />}
      <Beat store={store} of={count} tell={() => audio.play('tick', { volume: 0.8 })} />
      <Beat store={store} of={(h) => (h.ph === 'play' && !h.gold && h.left <= 10 ? h.left : 0)} tell={() => audio.play('tick', { volume: 0.5, rate: 1.3 })} />

      {ph === 'intro' && own && !trying ? (
        <View style={[styles.over, wide ? { top: top + 62 } : { top: '30%' }]} pointerEvents="none">
          <View style={[styles.sign, { borderColor: TEAMS[team] }]}>
            <Text variant="heading" style={{ color: TEAM_INK[team] }}>{t(team === 0 ? 'arcade.giantball.youRed' : 'arcade.giantball.youBlue')}</Text>
            <Text variant="caption" style={styles.center}>{g.team.flatMap((x, i) => (x === team && i !== seat ? [name(i)] : [])).join(' · ')}</Text>
          </View>
        </View>
      ) : null}
      {choosing ? (
        <View style={[styles.over, { bottom: bottom + (wide ? 4 : 60) }]} pointerEvents="box-none">
          <HookPick chosen={String(options.hook ?? 'long')} width={Math.min(win.width - side * 2, wide ? 620 : 460)} tint={TEAM_INK[team]!} onPick={(id) => { feel('tap'); audio.play('grapple', { volume: 0.5 }); kit.set({ hook: id }); }} />
        </View>
      ) : null}
      {call && !ended ? (
        <View style={[styles.over, { top: wide ? '24%' : '22%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]}>
              <Text variant="display" style={styles.center}>{call.text}</Text>
              {call.line ? <Text variant="heading" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {ended ? (
        <View style={[styles.over, { top: top + 58 }]} pointerEvents="none">
          <View style={[styles.sign, { borderColor: won === -1 ? colors.text : TEAMS[won] }]} accessibilityLiveRegion="polite"><Text variant="display" style={styles.center}>{title}</Text></View>
        </View>
      ) : null}
      {kit.sheet}
    </View>
  );
}

export function GiantballResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  const st = r?.stats;
  if (!r || !st?.team) return null;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.giantball.${BOTS[n % 8]!}`); };
  const columns = [['goals', 'colGoals'], ['assists', 'colAssists'], ['saves', 'colSaves'], ['tackles', 'colTackles']] as const;
  return (
    <View style={{ alignSelf: 'stretch', gap: 12 }}>
      {[0, 1].map((n) => {
        const seats = st.team!.flatMap((x, i) => (x === n ? [i] : [])).sort((a, b) => r.score[b]! - r.score[a]!);
        return (
          <View key={n} style={styles.table}>
            <View style={styles.line}>
              <View style={[styles.dot, { backgroundColor: TEAMS[n] }]} />
              <Text variant="bodyStrong" style={{ flex: 1, color: TEAM_INK[n] }}>{`${t(n === 0 ? 'arcade.giantball.red' : 'arcade.giantball.blue')} · ${st.total?.[seats[0] ?? 0] ?? 0}`}</Text>
              {columns.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.giantball.${label}`)}</Text>)}
            </View>
            {seats.map((i) => (
              <View key={i} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(i)}, ${columns.map(([k, label]) => `${t(`arcade.giantball.${label}`)} ${st[k]?.[i] ?? 0}`).join(', ')}`}>
                <View style={{ flex: 1, minWidth: 0 }}><Text variant={session.players[i]?.id === me ? 'bodyStrong' : 'body'} numberOfLines={1}>{name(i)}</Text></View>
                {columns.map(([k]) => <Text key={k} variant="body" style={styles.cell}>{st[k]?.[i] ?? 0}</Text>)}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}
