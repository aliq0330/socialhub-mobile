import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';
import { useTryingSlot } from '@/features/rewards';
import { Icon, Text, type IconName } from '@/shared/components';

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

import { AIRS, BAG, BTN, DAYS, M, SEATS, copsrobbersSim, type Air, type Day } from './engine/sim';
import { skyOf } from './engine/sky';
import { PLACES } from './engine/town';
import { copsrobbersKit } from './kit';
import { RINGS, SIDES, SIDE_INK, lookOf, pick } from './skins';
import { clockText, digest } from './view/hud';
import { buildCopsrobbers, type Fitting, type Moment } from './view/scene';
import { TownMap } from './view/TownMap';
import { useControls } from './view/useControls';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  bar: { position: 'absolute' as const, left: 0, right: 0, top: 0, flexDirection: 'row' as const, alignItems: 'flex-start' as const, justifyContent: 'space-between' as const, gap: 8 },
  end: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.7) },
  board: { flexDirection: 'row' as const, alignItems: 'stretch' as const, height: 48, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.88) },
  side: { minWidth: 62, paddingHorizontal: 12, flexDirection: 'row' as const, gap: 5, alignItems: 'center' as const, justifyContent: 'center' as const },
  mine: { position: 'absolute' as const, bottom: 4, left: 14, right: 14, height: 3, borderRadius: 2, backgroundColor: t.colors.text },
  figure: { fontSize: 27, lineHeight: 36, fontVariant: ['tabular-nums' as const] },
  time: { minWidth: 84, paddingHorizontal: 10, alignItems: 'center' as const, justifyContent: 'center' as const },
  cells: { height: 34, borderRadius: 17, paddingHorizontal: 12, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, backgroundColor: withAlpha(t.colors.background, 0.78) },
  cell: { width: 13, height: 13, borderRadius: 7, borderWidth: 2 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 10 },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 26, paddingVertical: 8, borderRadius: 18, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3, maxWidth: 540 },
  pill: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, paddingHorizontal: 14, minHeight: 34, borderRadius: 17, backgroundColor: withAlpha(t.colors.background, 0.82), maxWidth: 520 },
  center: { textAlign: 'center' as const },
  tag: { position: 'absolute' as const, left: 0, top: 0, width: 120, height: 18, marginLeft: -60, marginTop: -18, alignItems: 'center' as const, justifyContent: 'center' as const },
  tagText: { fontSize: 12, lineHeight: 15, paddingHorizontal: 6, borderRadius: 5, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.62) },
  sack: { flexDirection: 'row' as const, gap: 5, paddingHorizontal: 10, height: 38, borderRadius: 19, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.78) },
  coin: { width: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2 },
  breath: { height: 9, borderRadius: 5, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.75), alignSelf: 'flex-end' as const },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingVertical: 8 },
  figureCell: { width: 48, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
});

/** Names of the players the computer plays. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;
const PLACE_NAMES = { kuyumcu: 'placeKuyumcu', bakkal: 'placeBakkal', banka: 'placeBanka', konak: 'placeKonak', pazar: 'placePazar' } as const;

/** Name over a head; the scene tells the place in every picture. */
function Tag({ i, text, color, places, w, h }: { i: number; text: string; color: string; places: SharedValue<number[]>; w: number; h: number }) {
  const styles = useStyles(createStyles);
  const at = useAnimatedStyle(() => { const p = places.value; const on = p[i * 3 + 2] === 1; return { opacity: on ? 1 : 0, transform: [{ translateX: on ? p[i * 3]! * w : -400 }, { translateY: on ? p[i * 3 + 1]! * h : -400 }] }; });
  return <Animated.View style={[styles.tag, at]} pointerEvents="none"><Text variant="captionStrong" numberOfLines={1} style={[styles.tagText, { color }]}>{text}</Text></Animated.View>;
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

export function CopsrobbersView({ snapshot, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // the store's fitting room gives the game only a part of the screen
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const wide = win.width > win.height;
  const kit = useMatchKit(copsrobbersKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // The match begins on its side; the picture is built once the phone has turned.
  const read = useOptionsRead('copsrobbers');
  const turned = useTurned(!read ? null : options.hold === 'wide' && !fitting);
  const trying = useTryingSlot('copsrobbers') as Fitting | null | undefined;
  // hour and weather are known before the first word from the server (`engine/sky.ts`); a match on this phone draws its own
  const own_ = useRef(`${Date.now()}`);
  const sky = useMemo(() => (trying ? { day: 0, air: 0 } : skyOf(snapshot.room.settings as Readonly<Record<string, string | number | boolean>>, session.id === 'local' ? own_.current : session.id)), [trying, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- the rules of one match
  const played = useMemo(() => (session.id === 'local' ? { ...snapshot, room: { ...snapshot.room, settings: { ...snapshot.room.settings, day: DAYS[sky.day]!, weather: AIRS[sky.air]! } } } : snapshot), [snapshot, session.id, sky]);
  const mineLook = lookOf(options.jersey ?? 'classic', options.cap ?? 'navy', options.sack ?? 'jute', options.smoke ?? 'grey', options.wave ?? 'siren');
  const { hud, frame } = useParty(copsrobbersSim, { snapshot: played, session, playing, act }, mineLook, digest);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.copsrobbers.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g = hud.game;
  const over = hud.result;
  const controls = useControls(seat !== -1 && hud.status === 'play', options.follow !== 'free', options.turn === 'slow' ? 0.65 : options.turn === 'fast' ? 1.5 : 1, options.run === 'always' ? 'always' : options.run === 'edge' ? 'edge' : 'hold');
  const crew = useCrew(useMemo(() => Array.from({ length: SEATS }, (_, i) => session.players[i]?.id ?? null), [session.players]), SEATS);
  const looks = useMemo(() => { const l = [...hud.looks]; if (seat >= 0) { while (l.length <= seat) l.push(''); l[seat] = mineLook; } return l; }, [hud.looks, seat, mineLook]);

  const stage = useRef<StageHandle | null>(null);
  const places = useSharedValue<number[]>([]);
  const live = useSharedValue<number[]>([]);
  const drawn = useRef(0);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const [note, setNote] = useState<{ k: string; text: string; color: string } | null>(null);
  const steps = useRef(0);
  const moves = useRef<number[]>([]);

  const own = seat !== -1 && g !== null;
  const side = own ? g.side[seat] ?? 0 : 0;
  const ph = g?.ph;

  const moment = ({ v, fresh, tags, map, thunder, flutter }: Moment) => {
    places.value = tags;
    // the map needs no sixty pictures a second
    drawn.current += 1;
    if (options.map && drawn.current % 3 === 0) live.value = [...map];
    const o = v.own;
    const cop = o?.side === 1;
    const near = (x: number, y: number, z: number, far = 34) => (o ? Math.max(0.05, 1 - Math.hypot(x - o.x, (y - o.y) * 1.5, z - o.z) / far) : 0.5);
    const tell = (k: number, kind: string, text: string, color: string) => setNote({ k: `${kind}${k}`, text, color });
    if (thunder) audio.play('thunder', { volume: 0.7, rate: 0.9 + Math.random() * 0.2 });
    if (flutter > 0.05) audio.play('flutter', { volume: 0.6 * flutter });
    // what bodies do is heard when it begins
    v.men.forEach((q, i) => {
      const mine = i === v.me;
      const m = mine && o ? o.m : q.m;
      const was = moves.current[i];
      moves.current[i] = m;
      if (was === undefined || was === m || v.ph === 'meet') return;
      const loud = mine ? 1 : near(q.x, q.y, q.z, 24);
      if (m === M.dive) { audio.play('whoosh', { volume: 0.7 * loud }); if (mine) feel('tap'); }
      else if (m === M.slide) { audio.play(AIRS[v.air] === 'rain' ? 'skid' : 'slide', { volume: 0.7 * loud }); if (mine) feel('tap'); }
      else if (m === M.down) { audio.play('thump', { volume: 0.7 * loud, rate: 0.85 }); if (mine) feel('hit'); }
      else if (m === M.wire) { audio.play('rail', { volume: 0.7 * loud }); if (mine) feel('pick'); }
      else if (m === M.hole || was === M.hole) audio.play('door', { volume: 0.5 * loud, rate: 0.7 });
      else if (m === M.land) { audio.play('thump', { volume: 0.7 * loud, rate: 1.15 }); if (mine) feel('hit'); }
      else if (m === M.air && loud > 0.4 && (!mine || o!.vy > 1)) audio.play('jump', { volume: 0.3 * loud });
    });
    for (const [k, kind, who, x, z, n, y] of fresh) {
      const mine = who === v.me && who !== -1;
      const loud = mine ? 1 : near(x, y, z);
      if (kind === 'go') { audio.play('whistle', { volume: 0.6 }); setCall({ k: `g${k}`, text: t(cop ? 'arcade.copsrobbers.goCop' : 'arcade.copsrobbers.goThief'), color: SIDES[cop ? 1 : 0], hold: 900 }); }
      else if (kind === 'open') { audio.play('siren', { volume: 0.7 }); if (cop) { feel('good'); setCall({ k: `o${k}`, text: t('arcade.copsrobbers.open'), color: SIDES[1], hold: 800 }); } else tell(k, 'o', t('arcade.copsrobbers.openThief'), SIDE_INK[1]); }
      else if (kind === 'caught') {
        audio.play('tackle', { volume: Math.max(0.25, loud) });
        if (mine) { audio.play('lose', { volume: 0.5 }); feel('heavy'); setCall({ k: `c${k}`, text: t('arcade.copsrobbers.caughtYou'), line: t('arcade.copsrobbers.caughtBy', { name: name(n) }), color: colors.danger, hold: 1500 }); }
        else if (n === v.me) { audio.play('cheer', { volume: 0.6 }); feel('good'); setCall({ k: `c${k}`, text: t('arcade.copsrobbers.caughtMine'), line: name(who), color: SIDES[1], hold: 1300 }); }
        else tell(k, 'c', t('arcade.copsrobbers.caught', { name: name(who) }), SIDE_INK[1]);
      }
      else if (kind === 'jail') audio.play('slam', { volume: mine ? 0.9 : 0.35 * loud, rate: 0.8 });
      else if (kind === 'self') { if (mine) { audio.play('door'); setCall({ k: `s${k}`, text: t('arcade.copsrobbers.freeYou'), color: colors.success, hold: 1100 }); } }
      else if (kind === 'free') {
        audio.play('door', { volume: Math.max(0.4, loud) }); audio.play('cheer', { volume: cop ? 0.25 : 0.7 });
        if (mine) { feel('good'); setCall({ k: `f${k}`, text: t('arcade.copsrobbers.freeMine'), line: t('arcade.copsrobbers.freeCount', { count: n }), color: colors.success, hold: 1500 }); }
        else if (!cop && o && o.safe > 0 && Math.hypot(o.x - x, o.z - z) < 8) { feel('good'); setCall({ k: `f${k}`, text: t('arcade.copsrobbers.freeYou'), line: t('arcade.copsrobbers.freeBy', { name: name(who) }), color: colors.success, hold: 1500 }); }
        else tell(k, 'f', t('arcade.copsrobbers.freeOther', { name: name(who) }), colors.success);
      }
      else if (kind === 'alarm') { audio.play('alarmbell', { volume: cop ? 0.8 : Math.max(0.3, loud) }); if (mine) feel('good'); const id = PLACES[n]?.id; if (id) tell(k, 'a', t('arcade.copsrobbers.robbed', { place: t(`arcade.copsrobbers.${PLACE_NAMES[id]}`) }), colors.warning); }
      else if (kind === 'pick') { audio.play('coins', { volume: 0.8 * loud }); if (mine) feel('pick'); }
      else if (kind === 'back') { audio.play('coins', { volume: 0.8 * loud, rate: 0.85 }); if (mine) feel('pick'); }
      else if (kind === 'home') {
        audio.play('cash', { volume: mine ? 1 : cop ? 0.35 : 0.5 });
        if (mine) { feel('good'); setCall({ k: `h${k}`, text: t('arcade.copsrobbers.home', { count: n }), color: colors.warning, hold: 1300 }); } else tell(k, 'h', t('arcade.copsrobbers.homeOther', { name: name(who), count: n }), SIDE_INK[0]);
      }
      else if (kind === 'gemhere') { audio.play('glasschime'); feel('hit'); setCall({ k: `e${k}`, text: t('arcade.copsrobbers.gemHere'), line: t(cop ? 'arcade.copsrobbers.gemCop' : 'arcade.copsrobbers.gemThief'), color: colors.info, hold: 2200 }); }
      else if (kind === 'gem') { audio.play('glasschime', { volume: Math.max(0.5, loud), rate: 1.2 }); if (mine) { feel('good'); setCall({ k: `e${k}`, text: t('arcade.copsrobbers.gemMine'), color: colors.info, hold: 1500 }); } else tell(k, 'e', t('arcade.copsrobbers.gemTaken', { name: name(who) }), colors.info); }
      else if (kind === 'gemgone') tell(k, 'e', t('arcade.copsrobbers.gemGone'), colors.info);
      else if (kind === 'fizz') { audio.play('fizz', { volume: loud }); if (mine) { feel('good'); tell(k, 'z', t('arcade.copsrobbers.fizz'), colors.warning); } }
      else if (kind === 'smoke') { audio.play('power', { volume: 0.4 * loud, rate: 0.6 }); audio.play('whoosh', { volume: 0.8 * loud, rate: 0.6 }); if (mine) feel('hit'); }
      else if (kind === 'whistle') { audio.play('whistle', { volume: Math.max(0.2, loud) }); if (mine) { feel('good'); tell(k, 'w', n > 0 ? t('arcade.copsrobbers.whistleSeen', { count: n }) : t('arcade.copsrobbers.whistleNone'), SIDE_INK[1]); } else if (!cop && o && (v.men[v.me]?.f ?? 0) & 4) { feel('bad'); tell(k, 'w', t('arcade.copsrobbers.marked'), colors.danger); } }
      else if (kind === 'camp') { if (mine) { audio.play('klaxon', { volume: 0.4 }); feel('bad'); } }
      else if (kind === 'last') { audio.play('klaxon', { volume: 0.7 }); feel('hit'); setCall({ k: `l${k}`, text: t('arcade.copsrobbers.last'), line: t('arcade.copsrobbers.lastLine'), color: colors.warning, hold: 2000 }); }
      else if (kind === 'gang') { audio.play('siren'); audio.play('roar', { volume: cop ? 1 : 0.3 }); feel(cop ? 'good' : 'heavy'); setCall({ k: `n${k}`, text: t('arcade.copsrobbers.gang'), line: n > 0 ? t('arcade.copsrobbers.gangLine', { count: n }) : t('arcade.copsrobbers.gangNone'), color: SIDES[1], hold: 2400 }); }
      else if (kind === 'half') { audio.play('whistle', { volume: 0.8 }); }
    }
    if (o && o.g && (v.ph === 'play' || v.ph === 'head') && Math.hypot(o.vx, o.vz) > 3) { const fast = Math.hypot(o.vx, o.vz) > 5.6; if (v.k < steps.current) steps.current = v.k; if (v.k - steps.current >= (fast ? 8 : 10)) { steps.current = v.k; audio.play('footstep', { volume: fast ? 0.24 : 0.16, rate: 0.95 + Math.random() * 0.15 }); } }
  };
  const now = useRef({ frame, moment, read: controls.read, looks });
  now.current = { frame, moment, read: controls.read, looks };

  const count = ph === 'head' && own && side === 1 ? g!.t : 0;
  useEffect(() => { if (count > 0) audio.play('tick', { volume: 0.8 }); }, [count, audio]);
  const last = ph === 'play' && g!.t <= 10 ? g!.t : 0;
  useEffect(() => { if (last > 0) audio.play('tick', { volume: 0.55, rate: 1.3 }); }, [last, audio]);
  const ended = ph === 'end' || ph === 'over';
  const won = !!g && own && g.won.includes(seat);
  useEffect(() => {
    if (!ended) return;
    audio.play(won || seat === -1 ? 'win' : 'lose');
    if (won) audio.play('roar', { volume: 0.6 });
    feel(won ? 'good' : 'hit');
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps -- once at the end

  const day: Day = DAYS[sky.day] ?? 'noon';
  const air: Air = AIRS[sky.air] ?? 'clear';
  const shape = [options.camera, options.guide, options.prints, options.shake, options.ring ?? 'side', day, air, motion, crew !== null, trying ?? ''].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [camera, guide, prints, shake, ring] = shape.split('|');
    return buildCopsrobbers(renderer, quality, {
      crew: crew ?? [], mine: seat, ring: pick(RINGS, ring), camera: camera as 'near', guide: guide === 'true', prints: prints === 'true', shake: shake === 'true', motion, day, air, show: trying ?? null,
    }, controls.look, { frame: (dt, input) => now.current.frame(dt, input), input: () => now.current.read(), moment: (m) => now.current.moment(m), looks: () => now.current.looks });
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
  const u = Math.round((wide ? Math.min(66, win.height * 0.17) : Math.min(68, win.width * 0.165)) * big);
  const bottom = Math.max(insets.bottom, 10) + 8;
  const edge = Math.max(insets.left, insets.right, 14);
  const top = wide ? (fitting ? Math.max(insets.top, 6) : 8) : insets.top + 6;
  const press = (bit: number) => (down: boolean) => controls.press(bit, down);
  const plays = own && !over && !ended && !trying;
  const o = plays ? g.own : null;
  const free = !!o && o.jail === 0 && !o.held;
  const acting = plays && (ph === 'play' || ph === 'head' || ph === 'meet');
  const cop = side === 1;
  const hint = !options.hints || !o || !g || ph !== 'play' ? null
    : o.held ? null
    : o.jail > 0 ? t('arcade.copsrobbers.hintJail', { count: o.jail })
    : o.camp ? t('arcade.copsrobbers.hintCamp')
    : o.save > 0 ? t('arcade.copsrobbers.hintSaving')
    : o.busy > 0 ? t('arcade.copsrobbers.hintTaking')
    : cop ? (o.prey && o.main === 8 ? t('arcade.copsrobbers.hintCatch') : g.t > 8 && g.half < 3 && g.loot[g.half - 1] === 0 ? t('arcade.copsrobbers.hintCop') : null)
    : o.gem ? t('arcade.copsrobbers.hintGem')
    : o.full ? t('arcade.copsrobbers.hintFull')
    : o.jump === 1 ? t('arcade.copsrobbers.hintWire') : o.jump === 2 ? t('arcade.copsrobbers.hintDrain')
    : o.bag > 0 ? t('arcade.copsrobbers.hintHome')
    : g.half < 3 && g.loot[g.half - 1] === 0 ? t('arcade.copsrobbers.hintThief') : null;
  const jailed = g ? g.jail.flatMap((n, i) => (g.side[i] === 0 ? [n > 0] : [])) : [];
  const teams = g ? ([g.us, g.us === 0 ? 1 : 0] as const).map((team) => ({ team, gold: g.loot[team] ?? 0, side: (g.half === 3 && own ? (team === g.us ? side : 1 - side) : g.half === 2 ? 1 - team : team) as 0 | 1 })) : [];
  const jump: { icon: IconName; label: string } = o?.jump === 1 ? { icon: 'git-commit', label: t('arcade.copsrobbers.wire') } : o?.jump === 2 ? { icon: 'enter', label: t('arcade.copsrobbers.drain') } : { icon: 'arrow-up', label: t('arcade.copsrobbers.jump') };
  const wind = o ? o.wind / 12 : 1;

  const wideBtn = Math.round(u * 1.42);
  const buttons = acting && free && o ? (
    <View style={{ gap: 9, alignItems: options.swap ? 'flex-start' : 'flex-end' }} pointerEvents="box-none">
      <View style={[styles.row, options.swap ? { flexDirection: 'row-reverse' } : null]} pointerEvents="box-none">
        <HoldButton icon={cop ? 'megaphone' : 'cloud'} label={o.use > 0 ? String(o.use) : t(cop ? 'arcade.copsrobbers.whistle' : 'arcade.copsrobbers.smoke')} name={t(cop ? 'arcade.copsrobbers.whistleName' : 'arcade.copsrobbers.smokeName')} size={{ w: u, h: u }} color={o.use > 0 ? colors.surfaceRaised : colors.primary} ink={o.use > 0 ? colors.text : colors.onPrimary} fill={o.useFill < 8 ? o.useFill / 8 : undefined} dim={o.use > 0} onChange={press(BTN.use)} />
        <HoldButton icon={jump.icon} label={jump.label} name={t('arcade.copsrobbers.jumpName')} size={{ w: u, h: u }} color={o.jump > 0 ? colors.success : colors.surfaceRaised} ink={o.jump > 0 ? colors.background : colors.text} onChange={press(BTN.jump)} />
      </View>
      <View style={[styles.row, options.swap ? { flexDirection: 'row-reverse' } : null]} pointerEvents="box-none">
        {options.run === 'hold' ? <HoldButton icon="walk" label={t('arcade.copsrobbers.run')} name={t('arcade.copsrobbers.runName')} size={{ w: Math.round(u * 1.18), h: Math.round(u * 1.18) }} color={o.spent ? colors.danger : colors.surfaceRaised} ink={o.spent ? colors.background : colors.text} dim={o.spent} onChange={press(BTN.run)} /> : null}
        <HoldButton icon={cop ? 'hand-left' : 'trending-down'} label={t(cop ? 'arcade.copsrobbers.catch' : 'arcade.copsrobbers.slide')} name={t(cop ? 'arcade.copsrobbers.catchName' : 'arcade.copsrobbers.slideName')} size={{ w: wideBtn, h: wideBtn }} color={o.main === 8 ? (cop && !o.prey ? withAlpha(SIDES[1], 0.75) : SIDES[side]) : colors.surfaceRaised} ink={o.main === 8 ? colors.background : colors.text} fill={o.main < 8 ? o.main / 8 : undefined} dim={o.main < 8} onChange={press(BTN.main)} />
      </View>
      <View style={[styles.breath, { width: wideBtn + (options.run === 'hold' ? Math.round(u * 1.18) + 10 : 0) }]} accessible accessibilityLabel={t('arcade.copsrobbers.breath', { count: Math.round(wind * 100) })}>
        <View style={{ height: '100%', width: `${Math.round(wind * 100)}%`, backgroundColor: o.spent ? colors.danger : wind < 0.35 ? colors.warning : colors.success }} />
      </View>
    </View>
  ) : <View />;
  const stickW = Math.round(win.width * (wide ? 0.36 : 0.42));
  const stickH = Math.round(Math.min(win.height * (wide ? 0.66 : 0.34), 300));
  const mapW = Math.round(wide ? Math.min(158, win.width * 0.19) : Math.min(150, win.width * 0.38));
  const title = !g ? '' : seat === -1 ? t('arcade.copsrobbers.overWatch') : t(won ? 'games.results.youWon' : 'arcade.copsrobbers.lost');
  const target = g && g.half === 2 ? (g.loot[0] ?? 0) : 0;

  const bagShown = acting && free && o && !cop ? (
    <View style={styles.sack} accessible accessibilityLabel={t('arcade.copsrobbers.bag', { count: o.bag })}>
      {Array.from({ length: BAG }, (_, i) => <View key={i} style={[styles.coin, i < o.bag ? { backgroundColor: colors.warning, borderColor: colors.warning } : { borderColor: withAlpha(colors.text, 0.35) }]}>{i < o.bag ? <Icon name="coin" size={16} color={colors.background} /> : null}</View>)}
      {o.gem ? <View style={[styles.coin, { backgroundColor: colors.info, borderColor: colors.info }]}><Icon name="diamond" size={14} color={colors.background} /></View> : null}
    </View>
  ) : null;

  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSpace((s) => (s?.width === width && s.height === height ? s : { width, height })); }}>
      {fitting ? null : <StatusBar hidden={wide} />}
      <View style={styles.fill}>
        {crew && read && turned ? <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.copsrobbers.sceneLabel', { a: g?.loot[0] ?? 0, b: g?.loot[1] ?? 0 })} onReady={() => stage.current?.wake()} lively /> : null}
      </View>
      {plays ? <GestureDetector gesture={gaze}><View style={styles.fill} collapsable={false} accessibilityLabel={t('arcade.copsrobbers.lookName')} /></GestureDetector> : null}
      {options.names && g && !trying ? <View style={styles.fill} pointerEvents="none">{Array.from({ length: SEATS }, (_, i) => <Tag key={i} i={i} text={name(i)} color={SIDE_INK[g.side[i] ?? 0]} places={places} w={win.width} h={win.height} />)}</View> : null}

      {plays ? (
        <View style={[styles.bottom, { paddingBottom: bottom, paddingHorizontal: edge, flexDirection: options.swap ? 'row-reverse' : 'row' }]} pointerEvents="box-none">
          {acting ? <Joystick size={Math.round(u * 1.95)} area={{ w: stickW, h: stickH }} fixed={options.stick === 'fixed'} label={t('arcade.copsrobbers.walk')} onChange={controls.stick} /> : <View />}
          {buttons}
        </View>
      ) : null}
      {bagShown && wide ? <View style={[styles.over, { bottom }]} pointerEvents="none">{bagShown}</View> : null}

      <View style={[styles.bar, { paddingTop: top, paddingHorizontal: edge }]} pointerEvents="box-none">
        <View style={{ gap: 8, alignItems: 'flex-start', width: wide ? mapW : 46 }} pointerEvents="box-none">
          <StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.background, 0.7)} />
          {options.map && g && !trying && !ended && ph !== 'swap' ? <TownMap width={mapW} places={g.places} live={live} side={g.side} me={seat} /> : null}
        </View>
        {g && !trying ? (
          <View style={styles.board} pointerEvents="none" accessible accessibilityLabel={`${t('arcade.copsrobbers.us')} ${teams[0]!.gold}, ${t('arcade.copsrobbers.them')} ${teams[1]!.gold}, ${t('games.play.timeLeft', { count: g.t })}`}>
            {teams.flatMap((x, n) => {
              const box = <View key={n} style={[styles.side, { backgroundColor: withAlpha(SIDES[x.side], 0.55) }]}><Icon name="coin" size={16} color={colors.warning} /><Text variant="title" style={styles.figure}>{x.gold}</Text>{own && n === 0 ? <View style={styles.mine} /> : null}</View>;
              return n === 0 ? [box, <View key="t" style={styles.time}><Text variant="heading" style={{ color: ph === 'play' && g.t <= 10 ? colors.danger : g.last ? colors.warning : colors.text, fontVariant: ['tabular-nums'] }}>{ph === 'play' || ph === 'head' ? clockText(g.t) : '–:––'}</Text>{g.last ? <Text variant="captionStrong" style={{ color: colors.warning, marginTop: -6 }}>{t('arcade.copsrobbers.double')}</Text> : null}</View>] : [box];
            })}
          </View>
        ) : <View />}
        <View style={{ gap: 8, alignItems: 'flex-end', width: wide ? mapW : 46 }} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={kit.openSettings} style={({ pressed }) => [styles.round, { opacity: pressed ? 0.75 : 1 }]}><Icon name="gear" size={21} color={colors.text} /></Pressable>
          {g && !trying && !ended && ph !== 'swap' ? (
            <View style={styles.cells} pointerEvents="none" accessible accessibilityLabel={t('arcade.copsrobbers.jailed', { count: jailed.filter(Boolean).length })}>
              <Icon name="lock" size={15} color={colors.text} />
              {jailed.map((x, i) => <View key={i} style={[styles.cell, { borderColor: x ? colors.danger : withAlpha(colors.text, 0.45), backgroundColor: x ? colors.danger : 'transparent' }]} />)}
            </View>
          ) : null}
          {wide ? null : bagShown}
        </View>
      </View>

      <View style={{ position: 'absolute', left: wide ? mapW + 20 : 14, right: wide ? mapW + 20 : 14, top: top + (wide ? 54 : 60 + mapW * 0.55), alignItems: 'center', gap: 6 }} pointerEvents="none">
        <StageNotice error={null} connection={connection} watching={!playing && !over} />
        {note && !ended ? <Pop k={note.k} hold={2300} still={!motion}><View style={styles.pill}><Text variant={options.bigText ? 'bodyStrong' : 'captionStrong'} style={[styles.center, { color: note.color }]}>{note.text}</Text></View></Pop> : null}
      </View>
      {hint ? <View style={[styles.over, wide ? { bottom: bottom + (cop ? 0 : 46) } : { top: top + 98 + mapW * 0.55 }]} pointerEvents="none"><View style={styles.pill}><Text variant={options.bigText ? 'bodyStrong' : 'captionStrong'} style={styles.center}>{hint}</Text></View></View> : null}
      {trying ? null : <ArenaWait hud={{ status: hud.status, count, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={t('arcade.copsrobbers.others')} motion={motion} />}

      {ph === 'meet' && !trying ? (
        <View style={[styles.over, { bottom: bottom + (wide ? 8 : stickH + 20) }]} pointerEvents="none">
          <Pop k={`m${g!.half}`} still={!motion}>
            <View style={[styles.sign, { borderColor: own ? SIDES[side] : colors.text }]}>
              <Text variant="display" style={[styles.center, { color: own ? SIDE_INK[side] : colors.text }]}>{!own ? t('arcade.copsrobbers.half', { n: g!.half }) : t(cop ? 'arcade.copsrobbers.youCop' : 'arcade.copsrobbers.youThief')}</Text>
              <Text variant="bodyStrong" style={styles.center}>{g!.half === 3 ? t('arcade.copsrobbers.lastRound') : target > 0 ? t(cop ? 'arcade.copsrobbers.keepUnder' : 'arcade.copsrobbers.beat', { count: cop ? target : target + 1 }) : t(cop ? 'arcade.copsrobbers.taskCop' : 'arcade.copsrobbers.taskThief')}</Text>
              {own ? <Text variant="caption" style={styles.center}>{g!.side.flatMap((x, i) => (x === side && i !== seat ? [name(i)] : [])).join(' · ')}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {ph === 'swap' && !trying ? (
        <View style={[styles.over, { top: top + 62 }]} pointerEvents="none">
          <Pop k={`w${g!.half}`} still={!motion}>
            <View style={[styles.sign, { borderColor: colors.warning }]}>
              <Text variant="display" style={styles.center}>{t(g!.half === 1 ? 'arcade.copsrobbers.swap' : 'arcade.copsrobbers.draw')}</Text>
              <Text variant="bodyStrong" style={styles.center}>{g!.half === 1 ? t('arcade.copsrobbers.swapLine', { count: g!.loot[0] ?? 0 }) : t('arcade.copsrobbers.drawLine')}</Text>
            </View>
          </Pop>
        </View>
      ) : null}
      {call && !ended && ph !== 'swap' && ph !== 'meet' ? (
        <View style={[styles.over, { top: wide ? '27%' : '30%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]}>
              <Text variant="display" style={styles.center}>{call.text}</Text>
              {call.line ? <Text variant="heading" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {ended && !trying ? (
        <View style={[styles.over, { top: top + 58 }]} pointerEvents="none">
          <View style={[styles.sign, { borderColor: won ? colors.warning : colors.text }]} accessibilityLiveRegion="polite"><Text variant="display" style={styles.center}>{title}</Text></View>
        </View>
      ) : null}
      {kit.sheet}
    </View>
  );
}

export function CopsrobbersResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  const st = r?.stats;
  if (!r || !st?.first) return null;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.copsrobbers.${BOTS[n % 8]!}`); };
  const columns = [['gold', 'colGold'], ['caught', 'colCaught'], ['freed', 'colFreed']] as const;
  const mine = session.players.findIndex((p) => p.id === me);
  const us = mine >= 0 ? st.first[mine] ?? 0 : 0;
  return (
    <View style={{ alignSelf: 'stretch', gap: 12 }}>
      {[us, 1 - us].map((team, n) => {
        const seats = st.first!.flatMap((x, i) => (x === team ? [i] : [])).sort((a, b) => r.score[b]! - r.score[a]!);
        return (
          <View key={team} style={styles.table}>
            <View style={styles.line}>
              <Icon name="coin" size={18} color={colors.warning} />
              <Text variant="bodyStrong" style={{ flex: 1 }}>{t(mine < 0 ? (n === 0 ? 'arcade.copsrobbers.teamA' : 'arcade.copsrobbers.teamB') : n === 0 ? 'arcade.copsrobbers.us' : 'arcade.copsrobbers.them')}{` · ${st.loot?.[seats[0] ?? 0] ?? 0}`}</Text>
              {columns.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.figureCell}>{t(`arcade.copsrobbers.${label}`)}</Text>)}
            </View>
            {seats.map((i) => (
              <View key={i} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(i)}, ${columns.map(([k, label]) => `${t(`arcade.copsrobbers.${label}`)} ${st[k]?.[i] ?? 0}`).join(', ')}`}>
                <View style={{ flex: 1, minWidth: 0 }}><Text variant={session.players[i]?.id === me ? 'bodyStrong' : 'body'} numberOfLines={1}>{name(i)}</Text></View>
                {columns.map(([k]) => <Text key={k} variant="body" style={styles.figureCell}>{st[k]?.[i] ?? 0}</Text>)}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}
