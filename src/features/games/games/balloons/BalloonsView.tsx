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
import { ArenaWait } from '../../kit/arena/ArenaCards';
import { HoldButton } from '../../kit/arena/HoldButton';
import { Joystick } from '../../kit/arena/Joystick';
import type { ArenaView } from '../../kit/arena/referee';
import { useParty } from '../../kit/arena/useParty';
import { useTurned } from '../../kit/orientation';
import { Pop } from '../../kit/Pop';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useOptionsRead } from '../../kit/useGameOptions';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { BTN } from './engine/body';
import { mapOf, modeOf, type MapId, type ModeId } from './engine/maps';
import { balloonsSim, SEATS } from './engine/sim';
import { balloonsKit } from './kit';
import { BALLOONS, BURSTS, DROPS, GUNS, SKIES, TEAMS, TEAM_INK, TRAILS, pick } from './skins';
import { clockText, digest, type BalloonsHud } from './view/hud';
import { buildBalloons, type Moment } from './view/scene';
import { useControls } from './view/useControls';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  bar: { position: 'absolute' as const, left: 0, right: 0, top: 0, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  goal: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: withAlpha(t.colors.background, 0.85) },
  track: { height: 12, borderRadius: 6, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.text, 0.16), borderWidth: 1.5, borderColor: 'transparent' },
  gate: { width: 6, height: 20, borderRadius: 3 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.7) },
  board: { flexDirection: 'row' as const, alignItems: 'stretch' as const, height: 48, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.88) },
  side: { minWidth: 58, paddingHorizontal: 10, alignItems: 'center' as const, justifyContent: 'center' as const },
  mine: { position: 'absolute' as const, bottom: 4, left: 14, right: 14, height: 3, borderRadius: 2, backgroundColor: t.colors.text },
  seatRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
  wins: { flexDirection: 'row' as const, gap: 4, marginTop: 4 },
  win: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: t.colors.text },
  mineRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  figure: { fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums' as const] },
  time: { minWidth: 82, paddingHorizontal: 10, alignItems: 'center' as const, justifyContent: 'center' as const },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 10 },
  middle: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 26, paddingVertical: 8, borderRadius: 18, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3, maxWidth: 520 },
  pill: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, paddingHorizontal: 14, minHeight: 34, borderRadius: 17, backgroundColor: withAlpha(t.colors.background, 0.82), maxWidth: 520 },
  center: { textAlign: 'center' as const },
  tag: { position: 'absolute' as const, left: 0, top: 0, width: 120, height: 18, marginLeft: -60, marginTop: -18, alignItems: 'center' as const, justifyContent: 'center' as const },
  tagText: { fontSize: 12, lineHeight: 15, paddingHorizontal: 6, borderRadius: 5, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.62) },
  finder: { position: 'absolute' as const, left: 0, top: 0, width: 58, height: 58, marginLeft: -29, marginTop: -29, alignItems: 'center' as const, justifyContent: 'center' as const },
  finderDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.85), borderWidth: 2.5, borderColor: t.colors.warning },
  needle: { position: 'absolute' as const, width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 11, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: t.colors.warning, top: -4 },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingVertical: 8 },
  cell: { width: 44, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dot: { width: 14, height: 14, borderRadius: 7 },
});

/** The giant balloon: the colour of the scene (`view/aims.ts`). */
const GIANT_TONE = '#FF4F7B';
/** Names of the players the computer plays. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;

/** Lines from the edges of the picture towards its middle: speed. */
const RUSH = Array.from({ length: 34 }, (_, i) => {
  const a = (i / 34) * Math.PI * 2 + Math.sin(i * 5.1) * 0.07; const w = 0.006 + 0.007 * Math.abs(Math.sin(i * 2.7)); const near = 74 + 16 * Math.abs(Math.sin(i * 3.9));
  const p = (r: number, b: number) => `${(Math.sin(b) * r).toFixed(1)} ${(Math.cos(b) * r).toFixed(1)}`;
  return `M${p(near, a)}L${p(150, a - w)}L${p(150, a + w)}Z`; // i18n-ignore: a path
}).join('');

/** Name over a head; the scene tells the place in every picture. */
function Tag({ i, text, color, places, w, h }: { i: number; text: string; color: string; places: SharedValue<number[]>; w: number; h: number }) {
  const styles = useStyles(createStyles);
  const at = useAnimatedStyle(() => { const p = places.value; const on = p[i * 3 + 2] === 1; return { opacity: on ? 1 : 0, transform: [{ translateX: on ? p[i * 3]! * w : -400 }, { translateY: on ? p[i * 3 + 1]! * h : -400 }] }; });
  return <Animated.View style={[styles.tag, at]} pointerEvents="none"><Text variant="captionStrong" numberOfLines={1} style={[styles.tagText, { color }]}>{text}</Text></Animated.View>;
}

/** Balloons of one player as small drops; none and out look different. */
function Drops({ n, color, size }: { n: number; color: string; size: number }) {
  const { colors } = useTheme();
  const w = size * 2.3;
  return (
    <Svg width={w} height={size * 1.7} viewBox="0 0 46 34">
      {n < 0 ? <Path d="M15 9L31 25M31 9L15 25" stroke={withAlpha(colors.text, 0.45)} strokeWidth={4} strokeLinecap="round" /> : [[23, 12], [11, 16], [35, 16]].map(([x, y], i) => <Path key={i} d={`M${x} ${y! + 12}c-6 -4 -8 -7 -8 -11a8 8 0 0 1 16 0c0 4 -2 7 -8 11z`} fill={i < n ? color : withAlpha(colors.text, 0.14)} stroke={i < n ? withAlpha(colors.background, 0.55) : 'none'} strokeWidth={1.4} />)}
    </Svg>
  );
}

/** A friend is falling: where, at their body or at the edge of the picture. */
function Finder({ sos, w, h, top }: { sos: SharedValue<number[]>; w: number; h: number; top: number }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const at = useAnimatedStyle(() => {
    const p = sos.value; const way = p[2] ?? 2; const a = p[3] ?? 0;
    if (way === 2) return { opacity: 0, transform: [{ translateX: -400 }, { translateY: -400 }] };
    if (way === 1) return { opacity: 1, transform: [{ translateX: p[0]! * w }, { translateY: Math.max(top, p[1]! * h) }] };
    const [s, c] = [Math.sin(a), -Math.cos(a)];
    const k = Math.min((w / 2 - 74) / Math.max(0.001, Math.abs(s)), (h / 2 - 54) / Math.max(0.001, Math.abs(c)));
    return { opacity: 1, transform: [{ translateX: w / 2 + s * k }, { translateY: Math.max(top, h / 2 + c * k) }] };
  });
  const needle = useAnimatedStyle(() => ({ opacity: sos.value[2] === 0 ? 1 : 0, transform: [{ rotate: `${sos.value[3] ?? 0}rad` }] }));
  return (
    <Animated.View style={[styles.finder, at]} pointerEvents="none">
      <Animated.View style={[styles.finder, { marginLeft: 0, marginTop: 0 }, needle]}><View style={styles.needle} /></Animated.View>
      <View style={styles.finderDot}><Icon name="hand-left" size={20} color={colors.warning} /></View>
    </Animated.View>
  );
}

/** What to do now, by the way to play; every third of a minute what the arena itself can do. */
function hintFor(g: BalloonsHud, team: number, t: ReturnType<typeof useT>): string {
  const turn = Math.floor(g.left / 9) % 3;
  if (turn === 2 && g.map === 'pirate') return t('arcade.balloons.hintRope');
  if (turn === 2 && g.map === 'space') return t('arcade.balloons.hintRing');
  if (turn === 1) return t('arcade.balloons.hint');
  if (g.mode === 'king') return t(g.goal?.hold === team ? 'arcade.balloons.hintKingHold' : 'arcade.balloons.hintKing');
  return t(g.mode === 'survival' ? 'arcade.balloons.hintSurvival' : g.mode === 'steal' ? 'arcade.balloons.hintSteal' : g.mode === 'giant' ? 'arcade.balloons.hintGiant' : 'arcade.balloons.hint');
}

/** What is played for, under the board: how long each team held the king's balloon, what it brought home, where the giant one hangs. */
function Goal({ g, wide }: { g: BalloonsHud; wide: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const q = g.goal;
  if (!q) return null;
  const w = wide ? 96 : 84;
  const label = g.mode === 'giant' ? t('arcade.balloons.barGiant', { side: t(q.at < 0 ? 'arcade.balloons.halfYellow' : 'arcade.balloons.halfPurple') }) : t(g.mode === 'king' ? 'arcade.balloons.barKing' : 'arcade.balloons.barSteal', { a: Math.floor(q.a), b: Math.floor(q.b), need: q.need });
  if (g.mode === 'giant') return (
    <View style={styles.goal} accessible accessibilityLabel={label}>
      <View style={[styles.gate, { backgroundColor: TEAMS[0] }]} />
      <View style={[styles.track, { width: w * 2 }]}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${50 + q.at * 2.5}%`, backgroundColor: withAlpha(TEAMS[0], 0.55) }} />
        <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: `${50 - q.at * 2.5}%`, backgroundColor: withAlpha(TEAMS[1], 0.7) }} />
      </View>
      <View style={[styles.gate, { backgroundColor: TEAMS[1] }]} />
      <View style={{ position: 'absolute', left: 22 + w + (q.at / 20) * w - 11, top: 2 }}><GiantIcon /></View>
    </View>
  );
  const side = (n: 0 | 1) => {
    const have = n === 0 ? q.a : q.b;
    const holds = q.hold === n;
    if (g.mode === 'steal') return <View key={n} style={{ flexDirection: n === 0 ? 'row-reverse' : 'row', gap: 1, width: w, alignItems: 'center' }}>{Array.from({ length: q.need }, (_, i) => <Svg key={i} width={22} height={26} viewBox="0 0 22 26"><Path d="M11 22c-6 -4 -8 -7 -8 -11a8 8 0 0 1 16 0c0 4 -2 7 -8 11zM9 25h4l-2 -3z" fill={i < have ? DROPS[n === 0 ? 1 : 0] : withAlpha(colors.text, 0.14)} stroke={i < have ? TEAM_INK[n] : withAlpha(colors.text, 0.35)} strokeWidth={1.6} /></Svg>)}</View>;
    return (
      <View key={n} style={{ flexDirection: n === 0 ? 'row' : 'row-reverse', alignItems: 'center', gap: 6 }}>
        <Text variant="bodyStrong" style={{ width: 24, textAlign: n === 0 ? 'right' : 'left', color: TEAM_INK[n], fontVariant: ['tabular-nums'] }}>{Math.floor(have)}</Text>
        <View style={[styles.track, { width: w }, holds ? { borderColor: colors.text } : null]}><View style={{ position: 'absolute', top: 0, bottom: 0, ...(n === 0 ? { right: 0 } : { left: 0 }), width: `${Math.min(100, (have / q.need) * 100)}%`, backgroundColor: TEAMS[n] }} /></View>
      </View>
    );
  };
  return (
    <View style={styles.goal} accessible accessibilityLabel={label}>
      {side(0)}
      {g.mode === 'king' ? <Svg width={30} height={24} viewBox="0 0 30 24"><Path d="M3 20L1.5 7l7 5L15 2l6.5 10l7 -5L27 20z" fill={q.hold === 0 || q.hold === 1 ? TEAMS[q.hold] : q.hold === 2 ? colors.danger : colors.warning} stroke={colors.text} strokeWidth={1.4} strokeLinejoin="round" /></Svg> : <Icon name="home" size={18} color={colors.text} />}
      {side(1)}
    </View>
  );
}
function GiantIcon() {
  const { colors } = useTheme();
  return <Svg width={22} height={26} viewBox="0 0 22 26"><Path d="M11 23c-7 -5 -9 -8 -9 -12a9 9 0 0 1 18 0c0 4 -2 7 -9 12z" fill={GIANT_TONE} stroke={colors.text} strokeWidth={1.8} /></Svg>;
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

export function BalloonsView({ snapshot, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // the store's fitting room gives the game only a part of the screen
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const wide = win.width > win.height;
  const kit = useMatchKit(balloonsKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // The match begins on its side; the picture is built once the phone has turned.
  const read = useOptionsRead('balloons');
  const turned = useTurned(!read ? null : options.hold === 'wide' && !fitting);
  const trying = useTryingSlot('balloons');
  // arena and way to play are known before the first word from the server (`engine/maps.ts`); a match on this phone draws its own surprise
  const own_ = useRef(`${Date.now()}`);
  const [map, mode] = useMemo((): [MapId, ModeId] => (trying ? ['isles', 'team'] : [mapOf({ ...snapshot.room.settings, match: session.id === 'local' ? own_.current : session.id }), modeOf(snapshot.room.settings)]), [trying, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- the rules of one match
  const played = useMemo(() => (session.id === 'local' ? { ...snapshot, room: { ...snapshot.room, settings: { ...snapshot.room.settings, map } } } : snapshot), [snapshot, session.id, map]);
  const { hud, frame } = useParty(balloonsSim, { snapshot: played, session, playing, act }, '', digest);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.balloons.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g = hud.game;
  const over = hud.result;
  const controls = useControls(seat !== -1 && hud.status === 'play', options.follow !== 'free', options.turn === 'slow' ? 0.65 : options.turn === 'fast' ? 1.5 : 1);
  const crew = useCrew(useMemo(() => Array.from({ length: SEATS }, (_, i) => session.players[i]?.id ?? null), [session.players]), SEATS);

  const stage = useRef<StageHandle | null>(null);
  const places = useSharedValue<number[]>([]);
  const sos = useSharedValue<number[]>([0, 0, 2, 0]);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  // gone from the screen, it leaves its place to the hint
  useEffect(() => { if (!call) return; const wait = setTimeout(() => setCall(null), call.hold + 1100); return () => clearTimeout(wait); }, [call]);
  const steps = useRef(0);

  const own = seat !== -1 && g !== null;
  const team = own ? g.team[seat] ?? 0 : 0;
  const ph = g?.ph;

  const moment = ({ v, fresh, tags, sos: s }: Moment) => {
    places.value = tags;
    sos.value = s;
    const o = v.own;
    const near = (x: number, y: number, z: number, far = 45) => (o ? Math.max(0.06, 1 - Math.hypot(x - o.x, y - o.y, z - o.z) / far) : 0.5);
    for (const [k, kind, who, x, y, z, n] of fresh) {
      const mine = who === v.me && who !== -1;
      const onMe = n === v.me && v.me !== -1;
      const loud = mine ? 1 : near(x, y, z);
      const say = (id: string, text: string, color: string, hold: number, line?: string) => setCall({ k: `${id}${k}`, text, line, color, hold });
      if (kind === 'fire') { audio.play('dart', { volume: 0.6 * loud, rate: 0.94 + Math.random() * 0.14 }); if (mine) feel('tap'); }
      else if (kind === 'pop') {
        audio.play('balloonpop', { volume: mine || onMe ? 1 : loud, rate: 0.9 + Math.random() * 0.22 });
        if (onMe) { feel('heavy'); if (o) say('p', o.n === 0 ? t('arcade.balloons.lastPopped') : t('arcade.balloons.left', { count: o.n }), colors.warning, 1100); } else if (mine) feel('good');
      } else if (kind === 'hit') { audio.play('smack', { volume: onMe || mine ? 0.9 : loud * 0.7 }); if (onMe) feel('heavy'); }
      else if (kind === 'miss') { if (loud > 0.5) audio.play('tap', { volume: 0.3 * loud }); }
      else if (kind === 'block') audio.play('bounce', { volume: 0.4 * loud, rate: 1.4 });
      else if (kind === 'lob') { audio.play('throw', { volume: 0.7 * loud }); if (mine) feel('pick'); }
      else if (kind === 'boom') { audio.play('boom', { volume: Math.max(0.2, loud), rate: 1.25 }); audio.play('balloonpop', { volume: loud, rate: 0.6 }); if (loud > 0.75) feel('heavy'); }
      else if (kind === 'thrown') { if (onMe) { audio.play('whirl', { volume: 0.7 }); feel('hit'); } }
      else if (kind === 'dash') audio.play('whoosh', { volume: 0.6 * loud });
      else if (kind === 'shove') { audio.play('bonk', { volume: onMe || mine ? 1 : loud }); if (onMe || mine) feel('heavy'); }
      else if (kind === 'jump') { if (loud > 0.4) audio.play('jump', { volume: 0.35 * loud }); }
      else if (kind === 'flap') { if (loud > 0.3) audio.play('flutter', { volume: 0.55 * loud }); }
      else if (kind === 'super') { audio.play('launch', { volume: loud }); if (mine) feel('heavy'); }
      else if (kind === 'land') { if (mine) { audio.play('thump', { volume: Math.min(0.7, 0.2 + n * 0.03), rate: 1.4 }); feel('tap'); } }
      else if (kind === 'climb') { if (mine) audio.play('grab', { volume: 0.5 }); }
      else if (kind === 'fall') { if (mine) { audio.play('whirl'); feel('bad'); say('f', t('arcade.balloons.falling'), colors.danger, 1500, t('arcade.balloons.fallingLine')); } else if (v.me >= 0 && v.team[who] === v.team[v.me]) audio.play('alarmbell', { volume: 0.35 }); }
      else if (kind === 'rope') { audio.play('grapple', { volume: mine || onMe ? 1 : loud }); if (mine || onMe) feel('pick'); if (onMe) say('r', t('arcade.balloons.held'), colors.success, 1400, name(who)); }
      else if (kind === 'saved') { audio.play('perfect', { volume: mine || onMe ? 1 : loud * 0.5 }); if (mine) { feel('good'); say('s', t('arcade.balloons.savedOne'), colors.success, 1400, name(n)); } else if (onMe) { feel('good'); say('s', t('arcade.balloons.savedMe'), colors.success, 1400); } }
      else if (kind === 'gift') audio.play('glasschime', { volume: 0.5 });
      else if (kind === 'got') { audio.play('power', { volume: loud }); if (mine) { feel('good'); say('g', t('arcade.balloons.gift'), colors.success, 1200, t('arcade.balloons.giftLine')); } }
      else if (kind === 'crack') audio.play('sand', { volume: Math.max(0.25, near(x, y, z, 70)), rate: 0.7 });
      else if (kind === 'storm') { audio.play('gong'); feel('hit'); say('w', t('arcade.balloons.storm'), colors.warning, 2200, t('arcade.balloons.stormLine')); }
      else if (kind === 'out') { audio.play('splash', { volume: onMe ? 1 : 0.55 }); if (onMe) { feel('bad'); if (v.back > 0) say('o', t('arcade.balloons.comeBack'), colors.danger, 1300, t('arcade.balloons.comeBackLine')); else say('o', t('arcade.balloons.out'), colors.danger, 1600, t('arcade.balloons.outLine')); } }
      else if (kind === 'go') { audio.play('whistle', { volume: 0.7 }); say('n', t('arcade.balloons.go'), colors.primary, 900, t(`arcade.balloons.aim_${v.mode}`)); }
      else if (kind === 'crown') { if (n > 1) audio.play('tick', { volume: 0.6 }); else { const good = v.me === -1 || v.team[v.me] === n; audio.play(good ? 'perfect' : 'gong', { volume: 0.7 }); say('k', t(n === 0 ? 'arcade.balloons.crownYellow' : 'arcade.balloons.crownPurple'), TEAMS[n]!, 1000); } }
      else if (kind === 'stole') { if (mine) { audio.play('power'); feel('good'); say('c', t('arcade.balloons.stole'), colors.success, 1300, t('arcade.balloons.stoleLine')); } else if (v.me !== -1 && v.team[v.me] === n) { audio.play('alarmbell', { volume: 0.7 }); say('c', t('arcade.balloons.robbed'), colors.danger, 1200); } else audio.play('grab', { volume: 0.6 }); }
      else if (kind === 'spill') { audio.play('flutter', { volume: loud }); if (mine) { feel('bad'); say('c', t('arcade.balloons.spill'), colors.warning, 1100); } }
      else if (kind === 'home') { if (v.me === -1 || v.team[v.me] === n) audio.play('glasschime', { volume: 0.7 }); if (mine) { feel('good'); say('c', t('arcade.balloons.home'), colors.success, 1100); } }
      else if (kind === 'brought') { const t_ = v.team[who] ?? 0; const good = v.me === -1 || v.team[v.me] === t_; audio.play(good ? 'cheer' : 'gong', { volume: 0.8 }); if (mine) feel('good'); say('c', t('arcade.balloons.brought'), TEAMS[t_]!, 1400, `${v.aim.got[0]} : ${v.aim.got[1]}`); }
      else if (kind === 'bump') { audio.play('thump', { volume: Math.min(1, 0.25 + n * 0.12) * loud, rate: 0.75 + Math.random() * 0.1 }); if (mine) feel('tap'); }
      else if (kind === 'goal') audio.play('whistle');
      else if (kind === 'back') { if (mine) { audio.play('launch', { volume: 0.6 }); feel('pick'); } }
      else if (kind === 'filled') { if (mine) { audio.play('power', { volume: 0.6 }); feel('pick'); } }
      else if (kind === 'swept') { audio.play('bonk', { volume: mine ? 1 : loud * 0.7 }); if (mine) { feel('heavy'); say('p', t('arcade.balloons.swept'), colors.warning, 1000); } }
      else if (kind === 'pulse') { audio.play('boom', { volume: loud * 0.8, rate: 1.6 }); if (mine) { feel('heavy'); say('p', t('arcade.balloons.pulse'), colors.info, 1000); } }
      else if (kind === 'ring') { audio.play('launch', { volume: loud, rate: 1.35 }); if (mine) feel('good'); }
      else if (kind === 'ride') { audio.play('grapple', { volume: loud, rate: 1.2 }); if (mine) feel('pick'); }
      else if (kind === 'bounce') { audio.play('bounce', { volume: loud, rate: 0.8 }); if (mine) feel('tap'); }
      else if (kind === 'round') { const good = v.me === -1 || v.team[v.me] === n; audio.play(good ? 'roar' : 'cheer', { volume: good ? 1 : 0.4 }); feel(good ? 'good' : 'bad'); const goal = fresh.some((e) => e[1] === 'goal'); say('x', n === -1 ? t('arcade.balloons.roundNone') : t(goal ? (n === 0 ? 'arcade.balloons.goalYellow' : 'arcade.balloons.goalPurple') : n === 0 ? 'arcade.balloons.roundYellow' : 'arcade.balloons.roundPurple'), n === -1 ? colors.text : TEAMS[n]!, 2600, `${v.wins[0]} : ${v.wins[1]}`); }
    }
    if (o && o.g && v.ph === 'play' && Math.hypot(o.vx, o.vz) > 3) { if (v.k < steps.current) steps.current = v.k; if (v.k - steps.current >= 9) { steps.current = v.k; audio.play('footstep', { volume: 0.18, rate: 0.95 + Math.random() * 0.15 }); } }
  };
  const now = useRef({ frame, moment, read: controls.read });
  now.current = { frame, moment, read: controls.read };

  const count = ph === 'count' ? g!.t : 0;
  useEffect(() => { if (count > 0) audio.play('tick', { volume: 0.8 }); }, [count, audio]);
  const last = ph === 'play' && !g!.storm && g!.left <= 10 ? g!.left : 0;
  useEffect(() => { if (last > 0) audio.play('tick', { volume: 0.5, rate: 1.3 }); }, [last, audio]);
  const gust = g?.gust ?? -1;
  useEffect(() => { if (gust === 0) audio.play('gust', { volume: 0.8 }); }, [gust, audio]);
  const ended = ph === 'end' || ph === 'over';
  const won = !g || g.wins[0] === g.wins[1] ? -1 : g.wins[0] > g.wins[1] ? 0 : 1;
  useEffect(() => {
    if (!ended) return;
    const good = won !== -1 && (seat === -1 || team === won);
    audio.play(good ? 'win' : won === -1 ? 'cheer' : 'lose');
    feel(good ? 'good' : 'hit');
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps -- once at the end

  const shape = [options.camera, options.guide, options.trails, options.shake, options.balloon ?? 'plain', options.gun ?? 'classic', options.sky ?? 'day', options.burst ?? 'team', options.trail ?? 'none', motion, crew !== null, trying ?? '', map, mode].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [camera, guide, trails, shake, balloon, gun, sky, burst, trail, , , tried, place, way] = shape.split('|');
    return buildBalloons(renderer, quality, {
      map: place as MapId, mode: way as ModeId,
      balloon: pick(BALLOONS, balloon), gun: pick(GUNS, gun), sky: pick(SKIES, sky), burst: pick(BURSTS, burst), trail: pick(TRAILS, trail),
      camera: camera as 'near', guide: guide === 'true', trails: trails === 'true', shake: shake === 'true', motion, crew: crew ?? [], mine: seat, show: tried ? (tried as 'balloon') : null,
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

  const big = options.buttons === 'large' ? 1.16 : 1;
  const u = Math.round((wide ? Math.min(66, win.height * 0.17) : Math.min(68, win.width * 0.16)) * big);
  const bottom = Math.max(insets.bottom, 10) + 8;
  const side = Math.max(insets.left, insets.right, 14);
  const top = wide ? (fitting ? Math.max(insets.top, 6) : 8) : insets.top + 6;
  const press = (bit: number) => (down: boolean) => controls.press(bit, down);
  const plays = own && !over && !ended && !trying;
  const acts = plays && !g.out;
  const title = won === -1 ? t('games.results.draw') : seat === -1 ? t(won === 0 ? 'arcade.balloons.yellowWon' : 'arcade.balloons.purpleWon') : t(team === won ? 'games.results.youWon' : 'arcade.balloons.lost');
  const pops = g && ph === 'play' ? g : null;
  const hint = !plays || !pops ? null
    : pops.back > 0 ? null : pops.out ? t('arcade.balloons.watching')
      : pops.held ? t('arcade.balloons.hintHeld') : pops.holds ? t('arcade.balloons.hintHolds') : pops.help ? t('arcade.balloons.hintHelp')
        : pops.outside ? t('arcade.balloons.ringLeft') : gust === 0 ? t('arcade.balloons.wind') : pops.ride ? t('arcade.balloons.ride') : pops.load ? t('arcade.balloons.hintCarry') : !options.hints ? null
          : pops.n === 0 ? t('arcade.balloons.hintNone') : !pops.ground ? t('arcade.balloons.hintAir') : hintFor(pops, team, t);

  const flat = colors.surfaceRaised;
  const pad = (bit: number, icon: 'hand-left' | 'balloon' | 'chevron-up-circle' | 'locate' | 'arrow-up', label: string, long: string, k: number, on: boolean, tone: string, ink: string, fill?: number) => (
    <HoldButton icon={icon} label={label} name={long} size={{ w: Math.round(u * k), h: Math.round(u * k) }} color={on ? tone : flat} ink={on ? ink : colors.text} fill={fill !== undefined && fill < 8 ? fill / 8 : undefined} dim={fill !== undefined && fill < 8} onChange={press(bit)} />
  );
  const buttons = acts ? (
    <View style={{ gap: 9, alignItems: options.swap ? 'flex-start' : 'flex-end' }} pointerEvents="box-none">
      <View style={[styles.row, options.swap ? { flexDirection: 'row-reverse' } : null]} pointerEvents="box-none">
        {pad(BTN.super, 'chevron-up-circle', t('arcade.balloons.super'), t('arcade.balloons.superName'), 1, g.super === 8, colors.info, colors.background, g.super)}
        {pad(BTN.bomb, 'balloon', t('arcade.balloons.bomb'), t('arcade.balloons.bombName'), 1, g.bomb === 8, TEAM_INK[team]!, colors.background, g.bomb)}
        {pad(BTN.push, 'hand-left', t(g.help || g.holds ? 'arcade.balloons.save' : 'arcade.balloons.push'), t(g.help || g.holds ? 'arcade.balloons.saveName' : 'arcade.balloons.pushName'), g.help || g.holds ? 1.12 : 1, g.help || g.holds || g.push === 8, g.help || g.holds ? colors.success : colors.warning, colors.background, g.help || g.holds ? undefined : g.push)}
      </View>
      <View style={[styles.row, options.swap ? { flexDirection: 'row-reverse' } : null]} pointerEvents="box-none">
        {pad(BTN.jump, 'arrow-up', t(g.ground ? 'arcade.balloons.jump' : g.air > 0 ? 'arcade.balloons.flap' : 'arcade.balloons.glide'), t('arcade.balloons.jumpName'), 1.28, false, flat, colors.text)}
        {pad(BTN.fire, 'locate', t('arcade.balloons.fire'), t('arcade.balloons.fireName'), 1.42, g.ammo > 0, colors.primary, colors.onPrimary, g.ammo * 2)}
      </View>
    </View>
  ) : <View />;
  const stickW = Math.round(win.width * (wide ? 0.36 : 0.4));
  const stickH = Math.round(Math.min(win.height * (wide ? 0.66 : 0.34), 300));
  const drops = wide ? 17 : 13;
  const seatsOf = (n: number) => (g ? g.team.flatMap((x, i) => (x === n ? [i] : [])) : []);
  const standing = (n: number) => seatsOf(n).filter((i) => g!.men[i]! >= 0).length;

  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSpace((s) => (s?.width === width && s.height === height ? s : { width, height })); }}>
      {fitting ? null : <StatusBar hidden={wide} />}
      <View style={styles.fill}>
        {crew && read && turned ? <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.balloons.sceneLabel', { place: t(`arcade.balloons.map_${map}`), a: g ? standing(0) : 4, b: g ? standing(1) : 4 })} onReady={() => stage.current?.wake()} lively /> : null}
      </View>
      {plays ? <GestureDetector gesture={gaze}><View style={styles.fill} collapsable={false} accessibilityLabel={t('arcade.balloons.lookName')} /></GestureDetector> : null}
      {options.names && g && !trying ? <View style={styles.fill} pointerEvents="none">{Array.from({ length: SEATS }, (_, i) => <Tag key={i} i={i} text={name(i)} color={TEAM_INK[g.team[i] ?? 0]!} places={places} w={win.width} h={win.height} />)}</View> : null}
      {acts ? <Finder sos={sos} w={win.width} h={win.height} top={top + 78} /> : null}

      {acts ? (
        <View style={[styles.bottom, { paddingBottom: bottom, paddingHorizontal: side, flexDirection: options.swap ? 'row-reverse' : 'row' }]} pointerEvents="box-none">
          <Joystick size={Math.round(u * 1.9)} area={{ w: stickW, h: stickH }} fixed={options.stick === 'fixed'} label={t('arcade.balloons.walk')} onChange={controls.stick} />
          {buttons}
        </View>
      ) : null}
      {acts && ph === 'play' ? (
        <View style={[styles.over, { bottom: wide ? bottom : bottom + u * 2.95 }]} pointerEvents="none">
          <View style={[styles.pill, styles.mineRow]} accessible accessibilityLabel={`${t('arcade.balloons.left', { count: g.n })}, ${t('arcade.balloons.darts', { count: g.ammo })}`}>
            <Drops n={g.n} color={TEAMS[team]!} size={20} />
            <View style={{ flexDirection: 'row', gap: 4 }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: 7, height: 17, borderRadius: 4, backgroundColor: i < g.ammo ? colors.primary : withAlpha(colors.text, 0.18) }} />)}</View>
          </View>
        </View>
      ) : null}

      <View style={[styles.bar, { paddingTop: top, paddingHorizontal: side }]} pointerEvents="box-none">
        <StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.background, 0.7)} />
        {g && !trying ? (
          <View style={styles.board} pointerEvents="none" accessible accessibilityLabel={`${t('arcade.balloons.yellow')} ${g.wins[0]}, ${t('arcade.balloons.standing', { count: standing(0) })}. ${t('arcade.balloons.purple')} ${g.wins[1]}, ${t('arcade.balloons.standing', { count: standing(1) })}. ${g.storm ? t(g.goal ? 'arcade.balloons.overtime' : 'arcade.balloons.storm') : t('games.play.timeLeft', { count: g.left })}`}>
            {[0, 1].flatMap((n) => {
              const box = (
                <View key={n} style={[styles.side, { backgroundColor: withAlpha(TEAMS[n]!, n === 0 ? 0.12 : 0.26) }]}>
                  <View style={wide ? styles.seatRow : [styles.seatRow, { width: drops * 4.8, flexWrap: 'wrap', gap: 0, justifyContent: 'center' }]}>{seatsOf(n).map((i) => <Drops key={i} n={g.men[i]!} color={DROPS[n]!} size={wide ? drops : drops * 0.82} />)}</View>
                  {own && team === n ? <View style={styles.mine} /> : null}
                </View>
              );
              const mid = (
                <View key="t" style={[styles.time, wide ? null : { minWidth: 66, paddingHorizontal: 4 }]}>
                  <Text variant={g.storm ? 'captionStrong' : 'heading'} numberOfLines={1} adjustsFontSizeToFit style={{ color: g.storm ? colors.warning : g.left <= 10 ? colors.danger : colors.text, fontVariant: ['tabular-nums'], lineHeight: 24 }}>{g.storm ? t(g.goal ? 'arcade.balloons.overtime' : 'arcade.balloons.stormShort') : clockText(g.left)}</Text>
                  <View style={styles.wins}>{[0, 1].flatMap((q) => Array.from({ length: g.need }, (_, i) => <View key={`${q}${i}`} style={[styles.win, { borderColor: TEAM_INK[q], backgroundColor: (q === 0 ? i >= g.need - g.wins[0] : i < g.wins[1]) ? TEAMS[q] : 'transparent' }, q === 1 && i === 0 ? { marginLeft: 6 } : null]} />))}</View>
                </View>
              );
              return n === 0 ? [box, mid] : [box];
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
        {g?.goal && !trying && !ended && ph !== 'intro' ? <Goal g={g} wide={wide} /> : null}
        {hint && !call ? <View style={styles.pill}><Text variant={options.bigText ? 'bodyStrong' : 'captionStrong'} style={styles.center}>{hint}</Text></View> : null}
      </View>
      {trying ? null : <ArenaWait hud={{ status: hud.status, count, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={t('arcade.balloons.others')} motion={motion} />}

      {ph === 'intro' && own && !trying ? (
        <View style={[styles.over, { bottom: bottom + (wide ? 12 : 236) }]} pointerEvents="none">
          <View style={[styles.sign, { borderColor: TEAMS[team] }]}>
            <Text variant="heading" style={{ color: TEAM_INK[team] }}>{t(team === 0 ? 'arcade.balloons.youYellow' : 'arcade.balloons.youPurple')}</Text>
            <Text variant="bodyStrong" style={styles.center}>{`${t(`arcade.balloons.mode_${g.mode}`)} · ${t(`arcade.balloons.map_${g.map}`)}`}</Text>
            <Text variant="body" style={styles.center}>{t(`arcade.balloons.aim_${g.mode}`)}</Text>
            <Text variant="caption" style={styles.center}>{g.team.flatMap((x, i) => (x === team && i !== seat ? [name(i)] : [])).join(' · ')}</Text>
          </View>
        </View>
      ) : null}
      {plays && g.out && g.back > 0 && ph === 'play' ? (
        <View style={[styles.over, { bottom: bottom + 24 }]} pointerEvents="none">
          <View style={[styles.pill, { minHeight: 44, paddingHorizontal: 20 }]} accessibilityLiveRegion="polite"><Drops n={3} color={TEAMS[team]!} size={20} /><Text variant="heading">{t('arcade.balloons.backIn', { count: g.back })}</Text></View>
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

export function BalloonsResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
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
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.balloons.${BOTS[n % 8]!}`); };
  const mode = modeOf(snapshot.room.settings);
  const feat = mode === 'king' ? 'featKing' : mode === 'steal' ? 'featSteal' : mode === 'giant' ? 'featGiant' : null;
  const columns: [string, 'colPops' | 'colOuts' | 'colSaves' | 'colLost' | 'featKing' | 'featSteal' | 'featGiant'][] = [...(feat ? [['feat', feat] as [string, typeof feat]] : []), ['pops', 'colPops'], ['outs', 'colOuts'], ['saves', 'colSaves'], ...(feat ? [] : [['lost', 'colLost'] as [string, 'colLost']])];
  return (
    <View style={{ alignSelf: 'stretch', gap: 12 }}>
      {[0, 1].map((n) => {
        const seats = st.team!.flatMap((x, i) => (x === n ? [i] : [])).sort((a, b) => r.score[b]! - r.score[a]!);
        return (
          <View key={n} style={styles.table}>
            <View style={styles.line}>
              <View style={[styles.dot, { backgroundColor: TEAMS[n] }]} />
              <Text variant="bodyStrong" style={{ flex: 1, color: TEAM_INK[n] }}>{`${t(n === 0 ? 'arcade.balloons.yellow' : 'arcade.balloons.purple')} · ${st.total?.[seats[0] ?? 0] ?? 0}`}</Text>
              {columns.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.balloons.${label}`)}</Text>)}
            </View>
            {seats.map((i) => (
              <View key={i} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(i)}, ${columns.map(([k, label]) => `${t(`arcade.balloons.${label}`)} ${st[k]?.[i] ?? 0}`).join(', ')}`}>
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
