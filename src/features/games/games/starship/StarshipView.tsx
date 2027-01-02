import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';
import { useTryingSlot } from '@/features/rewards';
import { Icon, Sheet, Text, type IconName } from '@/shared/components';

import { RoomChat } from '../../components/RoomChat';
import { useLocalTalk } from '../../kit/talk/useMatchChat';
import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { ArenaClock, ArenaWait } from '../../kit/arena/ArenaCards';
import type { Rect } from '../../kit/arena/keys';
import { HoldButton } from '../../kit/arena/HoldButton';
import { KeySpot, StickSpot } from '../../kit/arena/KeySpot';
import { Beat, Live, LiveHint, quiet, type Quiet } from '../../kit/arena/Live';
import { useKeyPlaces } from '../../kit/arena/useKeyPlaces';
import type { ArenaView } from '../../kit/arena/referee';
import { useParty, type PartyScene } from '../../kit/arena/useParty';
import { MatchTop } from '../../kit/MatchTop';
import { OverSheet } from '../../kit/OverSheet';
import { Pop } from '../../kit/Pop';
import { pushed, told, type CoachStep } from '../../kit/arena/coach';
import { NameTags, useNameTags } from '../../kit/arena/NameTags';
import { useCoach } from '../../kit/arena/useCoach';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useOptionsRead } from '../../kit/useGameOptions';
import { useHeld } from '../../kit/orientation';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { PLACE_IDS, placeIn, worldAt } from './engine/places';
import { BTN, MOST, PANEL, SAY, SKILLS, starshipSim, ventsFrom, wordOf, type View as SimView } from './engine/sim';
import { starshipKit } from './kit';
import { starshipKeys } from './keys';
import { HOLOS, ICES, LAMPS, PODS, SCREENS, SEAT_COLORS, SPACES, STAMPS, TABLES, TRAILS, pick } from './skins';
import { digest, kindOf, MEETING, roomOf, SHIP_MAP, type StarshipHud } from './view/hud';
import { JOB_ICONS, JobPanel, jobText } from './view/Jobs';
import { Meeting } from './view/Meeting';
import { buildStarship, type Moment, type StarshipScene } from './view/scene';
import { ShipMap } from './view/ShipMap';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0, gap: 6 },
  strip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 12 },
  bar: { flex: 1, height: 26, borderRadius: 7, overflow: 'hidden' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.82) },
  barFill: { position: 'absolute' as const, left: 0, top: 0, bottom: 0, backgroundColor: withAlpha(t.colors.success, 0.55) },
  square: { width: 46, height: 46, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.82) },
  pill: { alignSelf: 'flex-start' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, marginHorizontal: 12, paddingHorizontal: 11, minHeight: 30, borderRadius: 8, backgroundColor: withAlpha(t.colors.background, 0.82) },
  alert: { marginHorizontal: 12, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 9, paddingHorizontal: 14, minHeight: 40, borderRadius: 9, backgroundColor: t.colors.danger },
  middle: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 22, paddingVertical: 10, borderRadius: 12, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.92), borderWidth: 2.5, maxWidth: 440 },
  role: { position: 'absolute' as const, left: 14, right: 14, gap: 8, padding: 18, borderRadius: 14, borderWidth: 2.5, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.93), alignSelf: 'center' as const, maxWidth: 480 },
  center: { textAlign: 'center' as const },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 2, borderColor: t.colors.danger, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 6, backgroundColor: withAlpha(t.colors.background, 0.9) },
  trade: { alignSelf: 'stretch' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: withAlpha(t.colors.success, 0.16) },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 8 },
  cell: { width: 58, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dot: { width: 14, height: 14, borderRadius: 7 },
});

/** Names of the players the computer plays. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;

/** What the first match teaches. */
const COACH: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1200 }, { key: 'use', done: (i, b) => says(SAY.open)(i, b) }, told('report'), told('map')];
const says = (word: number) => (i: readonly number[], b: readonly number[] | null): boolean => i[3] !== b?.[3] && i[3]! >> 2 === word;
/** The traitor learns another trade. */
const TRAITOR: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1200 }, { key: 'freeze', done: says(SAY.freeze) }, { key: 'vent', done: says(SAY.vent) }, told('sabotage')];

/** Stick, the held button and the words. Every word stays long enough in the stream of inputs to reach the server. */
function useControls(on: boolean) {
  const ref = useRef({ x: 0, z: 0, hold: false, turn: 0, word: 0, at: 0, queue: [] as number[], wasd: new Set<string>() });
  const say = useCallback((word: number) => { const k = ref.current; if (k.queue.length < 16) k.queue.push(word); }, []);
  const read = useCallback((): [number, number, number, number] => {
    const k = ref.current;
    const now = Date.now();
    if (k.queue.length && now - k.at > (k.queue.length > 4 ? 45 : 80)) { k.turn += 1; k.word = wordOf(k.queue.shift()!, k.turn); k.at = now; }
    let [x, z] = [k.x, k.z];
    if (k.wasd.size) {
      const h = (...c: string[]) => (c.some((v) => k.wasd.has(v)) ? 1 : 0);
      x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'); // i18n-ignore: key codes
      z = h('KeyS', 'ArrowDown') - h('KeyW', 'ArrowUp'); // i18n-ignore: key codes
      const l = Math.hypot(x, z) || 1;
      x /= l; z /= l;
    }
    return [Math.round(x * 100), Math.round(z * 100), k.hold ? BTN.use : 0, k.word];
  }, []);
  const hold = useCallback((down: boolean) => { ref.current.hold = down; }, []);
  const stick = useCallback((x: number, z: number) => { ref.current.x = x; ref.current.z = z; }, []);
  const keys = useRef<Record<string, () => void>>({});
  // with a keyboard: arrows or WASD, E or space uses, R reports, F freezes, V the shaft, M the map
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const move = /^(Arrow|Key[WASD]$)/;
    const d = (e: KeyboardEvent) => { if (move.test(e.code)) { e.preventDefault(); ref.current.wasd.add(e.code); } else if (!e.repeat && keys.current[e.code]) { e.preventDefault(); keys.current[e.code]!(); } };
    const u = (e: KeyboardEvent) => { ref.current.wasd.delete(e.code); };
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    const k = ref.current;
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); k.wasd.clear(); };
  }, [on]);
  return useMemo(() => ({ say, read, hold, stick, keys }), [say, read, hold, stick]);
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

/** The side one wants to play is a setting, and the match begins with it: first the settings, then the ship. */
/** What the view itself follows; everything else has a part of its own (`kit/arena/Live.tsx`). */
const QUIET = ['ph', 'me', 'role', 'out', 'mates', 'won', 'why', 'room', 'at', 'bar', 'inVent', 'leaves', 'reveal'] as const;
const coarse = quiet<StarshipHud>(QUIET);

export function StarshipView(props: GameViewProps) {
  const ready = useOptionsRead('starship');
  const styles = useStyles(createStyles);
  return ready ? <Ship {...props} /> : <View style={styles.root} />;
}

/** In the store's fitting room: ice, pod and sky are seen at once instead of when the match comes to them. Changes only the picture. */
function showing(f: PartyScene<SimView> | null, slot: string): PartyScene<SimView> | null {
  if (!f) return f;
  const { v } = f;
  if (slot === 'holo') return v.own ? { ...f, v: { ...v, own: { ...v.own, ghost: 1 } } } : f;
  if (slot === 'table') return { ...f, v: { ...v, ph: 'talk' } };
  if (slot === 'pod' || slot === 'space' || slot === 'trail') return { ...f, v: { ...v, ph: (Date.now() / 1000) % 8 < 7 ? 'eject' : 'play', leaves: slot === 'space' ? -1 : Math.max(0, v.me) } };
  if (slot !== 'ice' || v.ph !== 'play' || !v.own) return f;
  const seat = v.me === 1 ? 0 : 1;
  return { ...f, v: { ...v, men: v.men.map((m, i) => (i === seat ? null : m)), ice: [{ seat, x: v.own.x + 1.3, z: v.own.z - 0.1, r: 0.3 }] }, at: f.at.map((a, i) => (i === seat ? null : a)) };
}

function Ship({ snapshot: given, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // the store's fitting room gives the game only a part of the screen
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const trying = useTryingSlot('starship');
  const wide = win.width > win.height * 1.05;
  // on its side the settings and the chat are views over the match, never windows of their own (kit/OverSheet.tsx)
  const ChatFrame = wide ? OverSheet : Sheet;
  const kit = useMatchKit(starshipKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // the match turns the phone on its side; the picture is built once it has turned
  const held = useHeld('starship', options.hold, fitting);
  const local = session.id === 'local';
  const talks = useLocalTalk() !== null || !local;
  // against the computer one may choose the side; the server has no such rule
  const [wish] = useState(String(options.side));
  // the place of this match: what the room chose, or drawn from the number of the match (against the computer: from a number of our own)
  const alone = useRef(String(Math.random()));
  const place = useMemo(() => (fitting ? 0 : placeIn({ ...given.room.settings, match: local ? alone.current : session.id })), [fitting, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- a match never changes its place
  const at = PLACE_IDS[place] ?? 'ship';
  const world = worldAt(place);
  const snapshot = useMemo<RoomSnapshot>(() => (local ? { ...given, room: { ...given.room, settings: { ...given.room.settings, map: at, ...(wish !== 'any' ? { wish } : null) } } } : given), [given, local, wish, at]);
  const { hud, frame, store, seats } = useParty(starshipSim, { snapshot, session, playing, act }, '', digest, coarse);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.starship.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g: Quiet<StarshipHud, typeof QUIET> | null = hud.game;
  const over = hud.result;
  const controls = useControls(seat !== -1 && hud.status === 'play');
  const crew = useCrew(useMemo(() => Array.from({ length: MOST }, (_, i) => session.players[i]?.id ?? null), [session.players]), seats);

  const [mates, role] = [g?.mates, g?.role];
  const people = useMemo(() => session.players.map((p) => ({ id: p.id, avatarUrl: p.avatarUrl ?? null })), [session.players]);
  const tags = useMemo(() => Array.from({ length: seats }, (_, i) => { const bad = (mates?.includes(i) ?? false) || (role === 1 && i === seat); return { text: name(i), color: bad ? colors.background : i === seat ? colors.text : SEAT_COLORS[i % 8]!, ground: bad ? colors.danger : undefined }; }), [seats, name, seat, colors, mates, role]);
  const names = useNameTags(tags, { w: win.width, h: win.height, top: insets.top + 52, first: seat });
  const coach = useCoach('starship', local && !fitting && hud.game?.ph === 'play' && options.hints, hud.game?.role === 1 ? TRAITOR : COACH, insets.top + 176, 10, hud.game?.role === 1 ? '.traitor' : '');
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<StarshipScene | null>(null);
  const live = useRef<SimView | null>(null);
  const [map, setMap] = useState(false);
  const [chat, setChat] = useState(false);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const steps = useRef(0);
  const siren = useRef(0);
  const splash = useRef(0);

  const ph = g?.ph;
  const own = seat !== -1 && g;
  const play = ph === 'play';
  const table = ph === 'talk' || ph === 'vote' || ph === 'count';

  const moment = ({ v, fresh, tags }: Moment) => {
    live.current = v;
    names.put(tags);
    const o = v.own;
    const near = (x: number, z: number) => (o ? Math.max(0, 1 - Math.hypot(x - o.x, z - o.z) / 9) : 0.5);
    for (const [k, kind, who, x, z, n] of fresh) {
      const mine = who === v.me && who !== -1;
      if (kind === 'freeze') {
        audio.play('freeze', { volume: mine || n === v.me ? 1 : near(x, z) });
        if (n === v.me) { feel('heavy'); setMap(false); setCall({ k: `f${k}`, text: t('arcade.starship.frozenYou'), line: t('arcade.starship.frozenYouLine'), color: colors.info, hold: 4200 }); } else if (mine) feel('hit');
      } else if (kind === 'cry') {
        // somebody was heard; nobody knows whether it was real
        audio.play('freeze', { volume: 0.55, rate: 1.25 });
        setCall({ k: `y${k}`, text: t('arcade.starship.cry', { room: t(`arcade.starship.in.${world.ids[n] ?? 'hall'}`) }), color: colors.warning, hold: 1900 });
      } else if (kind === 'vent') { audio.play('vent', { volume: mine ? 0.8 : near(x, z) }); if (mine) feel('tap'); }
      else if (kind === 'job') { if (mine) { audio.play('jobdone'); feel('good'); setCall({ k: `j${k}`, text: t('arcade.starship.jobDone'), color: colors.success, hold: 900 }); } }
      else if (kind === 'found' || kind === 'alarm') { audio.play('meeting'); feel('heavy'); setMap(false); }
      else if (kind === 'voted') audio.play('vote', { volume: mine ? 0.9 : 0.5 });
      else if (kind === 'eject') { audio.play('launch'); feel('hit'); }
      else if (kind === 'go') audio.play('good', { volume: 0.6 });
      else if (kind === 'blink') { audio.play('blackout', { rate: 1.3, volume: 0.8 }); feel('tap'); }
      else if (kind === 'seal') audio.play('door', { volume: mine ? 0.9 : near(x, z) * 0.7, rate: 1.3 });
      else if (kind === 'eye') { if (mine) audio.play('good', { volume: 0.5, rate: 1.3 }); }
      else if (kind === 'nothing') { audio.play('good'); setCall({ k: `n${k}`, text: t('arcade.starship.falseAlarm'), line: t('arcade.starship.falseAlarmLine'), color: colors.warning, hold: 2200 }); }
      else if (kind === 'leak') { audio.play('klaxon', { volume: 0.35, rate: 1.3 }); }
      else if (kind === 'flood') audio.play('steam', { volume: 0.7, rate: 0.7 });
      else if (kind === 'drained') audio.play('door', { volume: 0.5 });
      else if (kind === 'lit') { audio.play('good'); setCall({ k: `l${k}`, text: t('arcade.starship.lit'), color: colors.success, hold: 1200 }); }
      else if (kind === 'cooled') { audio.play('steam'); setCall({ k: `c${k}`, text: t(`arcade.starship.at.${at}.cooled`), color: colors.success, hold: 1600 }); }
      else if (kind === 'sabotage') {
        feel('hit');
        if (n === SAY.lights) { audio.play('blackout'); setCall({ k: `s${k}`, text: t('arcade.starship.darkTitle'), line: t(`arcade.starship.at.${at}.darkLine`), color: colors.warning, hold: 2200 }); }
        else if (n === SAY.melt) { audio.play('klaxon'); siren.current = v.k; setCall({ k: `s${k}`, text: t(`arcade.starship.at.${at}.meltTitle`), line: t('arcade.starship.meltLine'), color: colors.danger, hold: 2600 }); }
        else if (n === SAY.drift) { audio.play('blackout', { rate: 1.4 }); setCall({ k: `s${k}`, text: t(`arcade.starship.at.${at}.driftTitle`), line: t(`arcade.starship.at.${at}.driftLine`), color: colors.info, hold: 1800 }); }
        else audio.play('door', { volume: 0.9 });
      } else if (kind === 'unlock') audio.play('door', { volume: 0.4, rate: 1.2 });
    }
    if (v.melt > 0 && v.k - siren.current > 78) { siren.current = v.k; audio.play('klaxon', { volume: 0.5 }); }
    if (o && v.ph === 'play' && o.m === 1 && !o.ghost && o.vent < 0) { if (v.k < steps.current) steps.current = v.k; if (v.k - steps.current >= 10) { steps.current = v.k; if (v.wet > 0 && world.inFlood(v.flood, o.x, o.z) && v.k - splash.current > 20) { splash.current = v.k; audio.play('steam', { volume: 0.16, rate: 1.6 }); } audio.play('footstep', { volume: 0.22, rate: 0.95 + Math.random() * 0.15 }); } }
  };
  const now = useRef({ frame, moment, read: controls.read });
  now.current = { frame: trying ? (dt, input) => showing(frame(dt, input), trying) : frame, moment, read: () => coach.see(controls.read()) };

  // who am I, the seconds of a vote, and how it ended
  useEffect(() => { if (ph === 'intro') audio.play('reveal', { volume: 0.7 }); }, [ph === 'intro', audio]); // eslint-disable-line react-hooks/exhaustive-deps
  const won = g ? g.won : -1;
  useEffect(() => { if (won === -1 || !g) return; const good = seat === -1 || g.role === won; audio.play(good ? 'win' : 'lose'); feel(good ? 'good' : 'heavy'); }, [won]); // eslint-disable-line react-hooks/exhaustive-deps

  // words cover the lower part at the table; on its side the right part
  const talkH = Math.round(win.height * 0.6);
  const talkW = Math.round(Math.min(win.width * 0.5, 460));
  const covers = table || (over && !wide) ? (wide ? [0, talkW / win.width] : [table ? talkH / win.height : 0.12, 0]) : ph === 'intro' ? (wide ? [0, 0.46] : [0.36, 0]) : [0, 0];
  const cover = useRef(covers);
  cover.current = covers;
  useEffect(() => { scene.current?.cover(covers[0]!, covers[1]!); }, [covers[0], covers[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const onReady = useCallback((s: StageScene) => { scene.current = s as StarshipScene; scene.current.cover(cover.current[0]!, cover.current[1]!); stage.current?.wake(); }, []);
  const shape = [options.guide, options.shake, options.light ?? 'white', options.screen ?? 'classic', options.ice ?? 'frost', options.space ?? 'deep', options.pod ?? 'classic', options.trail ?? 'fire', options.holo ?? 'seat', options.table ?? 'plain', place, motion, crew !== null].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [guide, shake, light, screen, ice, space, pod, trail, holo, table, at] = shape.split('|');
    return buildStarship(renderer, quality, {
      guide: guide === 'true', shake: shake === 'true', motion, light: pick(LAMPS, light), screens: pick(SCREENS, screen), ice: pick(ICES, ice), space: pick(SPACES, space), pod: pick(PODS, pod), trail: pick(TRAILS, trail), holo: pick(HOLOS, holo), table: pick(TABLES, table), place: Number(at),
      crew: crew ?? [], mine: seat,
    }, { frame: (dt, input) => now.current.frame(dt, input), input: () => now.current.read(), moment: (m) => now.current.moment(m) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the crew is fixed once it is known (`shape`)
  }, [shape, motion]);

  const say = controls.say;
  const press = useCallback((word: number, sound = true) => { say(word); if (sound) { audio.play('tap'); feel('pick'); } }, [say, audio, feel]);
  const doIt = () => { const use = store.getState().game?.use ?? -1; if (!own) return; if (use === 200) press(SAY.alarm); else if (use >= 0) press(SAY.open); };
  const trade = () => { const k = store.getState().game?.skill; if (k === 1) press(SAY.seal); else if (k === 3) press(SAY.eye); else press(SAY.vent); };
  controls.keys.current = { KeyE: doIt, Space: doIt, KeyR: () => press(SAY.report), KeyF: () => press(SAY.freeze), KeyV: trade, KeyM: () => setMap((m) => !m), Escape: () => { press(SAY.close); setMap(false); } };

  const traitor = !!own && g.role === 1;
  const dead = !!own && g.out !== 0;
  const title = !g ? t('arcade.starship.title')
    : g.won >= 0 ? (seat === -1 ? t(g.won === 1 ? 'arcade.starship.traitorWon' : 'arcade.starship.crewWon') : t(g.role === g.won ? 'games.results.youWon' : 'arcade.starship.youLost'))
    : table ? t('arcade.starship.meeting') : g.room >= 0 && play ? t(`arcade.starship.place.${world.ids[g.room]!}`) : t('arcade.starship.title');
  const why = g && g.won >= 0 && (g.why === 'found' || g.why === 'frozen' || g.why === 'jobs' || g.why === 'time' || g.why === 'left') ? t(`arcade.starship.why.${g.why}`) : g && g.won >= 0 && g.why === 'melt' ? t(`arcade.starship.at.${at}.whyMelt`) : null;
  const hint = (g: StarshipHud): string | null => (why || !options.hints || g.ph !== 'play' ? null : seat === -1 ? t('arcade.starship.watch') : dead ? t('arcade.starship.hintGhost') : g.inVent >= 0 ? t('arcade.starship.hintVent') : g.chill === 2 ? t('arcade.starship.hintCold') : traitor ? t('arcade.starship.hintTraitor') : t('arcade.starship.hint'));

  const desk = useKeyPlaces('starship', starshipKeys, win, insets, options);
  const u = desk.ground.u;
  const bottom = Math.max(insets.bottom, 12) + 6;
  const side = Math.max(insets.left, insets.right, 14);
  const panel = !!own && play && g.at >= 0 && g.at !== PANEL.monitor;
  /** The round button: what it does now. The table cannot be called again at once: the button counts. */
  const work = (g: Pick<StarshipHud, 'use' | 'callIn'>, at: Rect, loud: boolean) => {
    const icon: IconName = g.use === 200 ? 'megaphone' : g.use >= 0 ? JOB_ICONS[kindOf(world, g.use)] ?? 'construct' : 'hand-left';
    const calling = g.use === 200 && g.callIn > 0;
    const text = g.use === 200 ? (calling ? t('arcade.starship.alarmIn', { n: g.callIn }) : t('arcade.starship.alarm')) : g.use >= 0 ? t(g.use >= PANEL.lights && g.use < PANEL.monitor ? 'arcade.starship.repair' : g.use === PANEL.monitor ? 'arcade.starship.look' : 'arcade.starship.work') : t('arcade.starship.use');
    const change = (d: boolean) => { if (d) doIt(); };
    return loud
      ? <HoldButton icon={icon} label={text} name={text} size={at} color={g.use >= 0 && !calling ? (g.use === 200 ? colors.danger : colors.primary) : colors.surfaceRaised} ink={g.use >= 0 && !calling ? (g.use === 200 ? colors.background : colors.onPrimary) : colors.textMuted} dim={g.use < 0 || calling} onChange={change} />
      : <HoldButton icon={icon} label={text} name={text} size={at} color={colors.surfaceRaised} ink={colors.text} onChange={change} />;
  };
  const tap = (word: number) => (down: boolean) => { if (down) press(word); };
  const away = trying === 'pod' || trying === 'space' || trying === 'trail';
  const buttons = !!own && play && !over && !away ? (
    <>
      {traitor && !dead ? (
        <>
          <KeySpot at={desk.at.sabotage}><Live store={store} keys={['sab', 'sabLeft']}>{(g) => <HoldButton icon="skull" label={g.sabLeft > 0 ? String(g.sabLeft) : t('arcade.starship.sabotageShort')} name={t('arcade.starship.sabotage')} size={desk.at.sabotage!} color={colors.surfaceRaised} ink={colors.danger} fill={g.sab < 8 ? g.sab / 8 : undefined} dim={g.sab < 8} onChange={(d) => { if (d) { setMap(true); audio.play('tap'); } }} />}</Live></KeySpot>
          <KeySpot at={desk.at.vent}><Live store={store} keys={['vent', 'inVent']}>{(g) => <HoldButton icon={g.inVent >= 0 ? 'exit' : 'enter'} label={t('arcade.starship.vent')} name={t(g.inVent >= 0 ? 'arcade.starship.ventOut' : 'arcade.starship.ventIn')} size={desk.at.vent!} color={g.vent >= 0 || g.inVent >= 0 ? colors.danger : colors.surfaceRaised} ink={g.vent >= 0 || g.inVent >= 0 ? colors.background : colors.textMuted} dim={g.vent < 0 && g.inVent < 0} onChange={tap(SAY.vent)} />}</Live></KeySpot>
        </>
      ) : null}
        {!dead ? <KeySpot at={desk.at.report}><Live store={store} keys={['report']}>{(g) => <HoldButton icon="notifications" label={t('arcade.starship.report')} name={t('arcade.starship.reportName')} size={desk.at.report!} color={g.report ? colors.warning : colors.surfaceRaised} ink={g.report ? colors.background : colors.textMuted} dim={!g.report} onChange={tap(SAY.report)} />}</Live></KeySpot> : null}
        {traitor && !dead
          ? <KeySpot at={desk.at.main}><Live store={store} keys={['prey', 'cold', 'coldLeft']}>{(g) => <HoldButton icon="snow" label={g.coldLeft > 0 ? String(g.coldLeft) : t('arcade.starship.freeze')} name={t('arcade.starship.freezeName')} size={desk.at.main!} color={g.prey && g.coldLeft === 0 ? colors.info : colors.surfaceRaised} ink={g.prey && g.coldLeft === 0 ? colors.background : colors.info} fill={g.coldLeft > 0 ? g.cold / 8 : undefined} dim={!g.prey || g.coldLeft > 0} onChange={tap(SAY.freeze)} />}</Live></KeySpot>
          : <KeySpot at={desk.at.main}><Live store={store} keys={['use', 'callIn']}>{(h) => work(h, desk.at.main!, true)}</Live></KeySpot>}
      {!traitor && !dead ? <Live store={store} keys={['skill', 'tool', 'toolOn']}>{(h) => (h.skill === 1 || h.skill === 3 ? <KeySpot at={desk.at.vent}><HoldButton icon={h.skill === 1 ? 'lock-closed' : 'eye'} label={h.tool > 0 ? String(h.tool) : t(h.skill === 1 ? 'arcade.starship.seal' : 'arcade.starship.eye')} name={t(h.skill === 1 ? 'arcade.starship.sealName' : 'arcade.starship.eyeName')} size={desk.at.vent!} color={h.toolOn && h.tool === 0 ? colors.success : colors.surfaceRaised} ink={h.toolOn && h.tool === 0 ? colors.background : colors.textMuted} dim={!h.toolOn || h.tool > 0} onChange={tap(h.skill === 1 ? SAY.seal : SAY.eye)} /></KeySpot> : null)}</Live> : null}
      {traitor && !dead ? <Live store={store} keys={['use', 'callIn']}>{(h) => (h.use >= 0 ? <KeySpot at={desk.at.work}>{work(h, desk.at.work!, false)}</KeySpot> : null)}</Live> : null}
    </>
  ) : null;

  const bars = g && !away && !table && !over && g.won < 0 && ph !== 'intro' && ph !== 'eject' ? (
    <>
      <View style={[styles.strip, wide ? { justifyContent: 'flex-end' } : null]} pointerEvents="box-none">
        <View style={[styles.bar, wide ? { flexGrow: 0, flexBasis: 170 } : null]} accessible accessibilityRole="progressbar" accessibilityLabel={t('arcade.starship.allJobs')} accessibilityValue={{ min: 0, max: 100, now: g.bar }}>
          <View style={[styles.barFill, { width: `${g.bar}%` }]} />
          <Text variant="captionStrong" numberOfLines={1} style={[styles.center, { fontSize: 12, lineHeight: 15 }]}>{t('arcade.starship.allJobs')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.map')} onPress={() => { setMap((m) => !m); audio.play('tap'); }} style={[styles.square, map && { borderColor: colors.primary }]}><Icon name="map" size={22} color={colors.text} /></Pressable>
      </View>
      <Live store={store} keys={['melt', 'dark', 'next', 'jobs', 'fake', 'flood', 'wet', 'chill', 'wading', 'skill', 'eye', 'passed']}>{(g) => <>
      {g.melt > 0 ? <Alert icon={at === 'submarine' ? 'water' : at === 'polar' ? 'flame' : 'nuclear'} text={g.fake ? t('arcade.starship.fakeNow', { n: g.fake }) : t(`arcade.starship.at.${at}.melting`, { n: g.melt })} motion={motion} /> : g.dark > 0 ? <Alert icon="flash-off" text={t('arcade.starship.darkNow')} motion={motion} /> : null}
      {g.next && !dead && g.melt === 0 && g.dark === 0 ? <View style={styles.pill} pointerEvents="none"><Icon name={JOB_ICONS[kindOf(world, g.next.at)] ?? 'construct'} size={16} color={colors.warning} /><Text variant="captionStrong" numberOfLines={1}>{t('arcade.starship.nextJob', { room: t(`arcade.starship.place.${world.ids[Math.max(0, roomOf(world, g.next.at))]!}`), job: t(jobText(at, kindOf(world, g.next.at), 'job')), n: g.next.far })}</Text></View>
        : own && !traitor && g.jobs.length > 0 && g.jobs.every((j) => j.done) ? <View style={styles.pill} pointerEvents="none"><Icon name="checkmark-circle" size={16} color={colors.success} /><Text variant="captionStrong">{t('arcade.starship.ownDone')}</Text></View> : null}
      {own && !dead && (g.chill > 0 || g.wading) ? <View style={[styles.pill, { backgroundColor: withAlpha(colors.info, 0.85) }]} pointerEvents="none"><Icon name={g.wading ? 'water' : 'snow'} size={16} color={colors.background} /><Text variant="captionStrong" style={{ color: colors.background }}>{t(g.wading ? 'arcade.starship.inWater' : g.chill === 2 ? 'arcade.starship.coldNow' : 'arcade.starship.coldSoon')}</Text></View>
        : g.flood > 0 && g.melt === 0 ? <View style={styles.pill} pointerEvents="none"><Icon name="water" size={16} color={colors.info} /><Text variant="captionStrong" numberOfLines={1}>{t(g.wet ? 'arcade.starship.floodNow' : 'arcade.starship.floodSoon')}</Text></View> : null}
      {own && !dead && g.skill === 3 && g.eye >= 0 ? <View style={styles.pill} pointerEvents="none"><Icon name="eye" size={16} color={colors.success} /><Text variant="captionStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{g.passed.length ? t('arcade.starship.passed', { room: t(`arcade.starship.place.${world.doors[g.eye]!.room}`), list: g.passed.slice(-3).reverse().map(([s, i]) => t('arcade.starship.passedOne', { name: name(i), n: s })).join(', ') }) : t('arcade.starship.passedNone', { room: t(`arcade.starship.place.${world.doors[g.eye]!.room}`) })}</Text></View> : null}
      </>}</Live>
    </>
  ) : null;

  const vents = own && g.inVent >= 0 && play ? ventsFrom(world, g.inVent).filter((i) => !(store.getState().game!.sealed & (1 << i))) : [];
  const mapW = Math.min(win.width - 24, wide ? Math.min(560, (win.height - 190) * 1.56) : 520);

  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSpace((s) => (s?.width === width && s.height === height ? s : { width, height })); }}>
      <View style={styles.fill}>
        {crew && held ? <Stage3D key={shape} ref={stage} build={build} options={options} label={g && g.room >= 0 ? t('arcade.starship.sceneLabel', { place: t(`arcade.starship.at.${at}.name`), room: t(`arcade.starship.place.${world.ids[g.room]!}`) }) : t('arcade.starship.title')} onReady={onReady} lively /> : null}
      </View>
      {options.names && g && !over && ph !== 'eject' ? <NameTags tags={tags} places={names.places} w={win.width} h={win.height} /> : null}
      {fitting ? null : <StatusBar hidden={wide} />}
      {buttons ? (
        <View style={styles.fill} pointerEvents="box-none">
          <StickSpot desk={desk} fixed={options.stick === 'fixed'} label={t('arcade.starship.stick')} onChange={controls.stick} />
          {buttons}
        </View>
      ) : null}
      <View style={[styles.top, wide ? { paddingHorizontal: Math.max(insets.left, insets.right), right: table ? talkW : 0 } : null]} pointerEvents="box-none">
        <MatchTop float title={title} line={why} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over || !g || g.won >= 0 || table ? undefined : <Live store={store} keys={['left']}>{(h) => <ArenaClock hud={{ left: h.left }} />}</Live>} />
        {bars}
        <View pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over && seat === -1} /></View>
      </View>

      {ph === 'intro' && g ? <Role g={store.getState().game ?? g} at={at} name={name} bottom={bottom + 6} motion={motion} watching={seat === -1} seats={seats} aside={wide ? Math.round(win.width * 0.46) : 0} /> : null}
      {trying === 'stamp' ? (
        <View style={styles.middle} pointerEvents="none">
          <Pop k={String(options.stamp)} still={!motion}><View style={[styles.sign, { borderColor: colors.borderStrong, gap: 8 }]}>
            <Text variant="heading">{name(Math.max(0, seat))}</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>{Array.from({ length: Math.min(6, seats) }, (_, i) => { const m = pick(STAMPS, options.stamp); return <Pop key={i} k={`${String(options.stamp)}${i}`} delay={200 + i * 220} still={!motion}><Icon name={m.icon as IconName} size={30} color={m.tone ?? SEAT_COLORS[i]!} /></Pop>; })}</View>
          </View></Pop>
        </View>
      ) : null}
      {vents.length > 0 ? (
        <View style={[styles.over, { bottom: bottom + u * 3.2, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }]} pointerEvents="box-none">
          {vents.map((i) => { const v = world.vents[i]!; const r = world.ids[Math.max(0, world.roomAt(v.x, v.z))]!; return <Pressable key={i} accessibilityRole="button" onPress={() => { press(SAY.crawl + i, false); audio.play('vent', { volume: 0.5 }); }} style={styles.chip}><Icon name="arrow-forward" size={16} color={colors.danger} /><Text variant="captionStrong">{t(`arcade.starship.place.${r}`)}</Text></Pressable>; })}
        </View>
      ) : null}
      {panel ? <View style={[styles.middle, { paddingBottom: wide ? 0 : u * 1.4, paddingTop: insets.top + (wide ? 40 : 60) }]} pointerEvents="box-none"><Pop still={!motion}><JobPanel key={g.at} at={g.at} live={live} say={(w) => { say(w); audio.play('tap', { volume: 0.7 }); }} hold={controls.hold} onClose={() => press(SAY.close)} /></Pop></View> : null}
      {own && play && !panel && (map || g.at === PANEL.monitor) ? (
        <View style={styles.middle} pointerEvents="box-none">
          <Pop still={!motion}><Live store={store} keys={SHIP_MAP}>{(h) => <ShipMap g={h} live={live} width={mapW} crowd={g.at === PANEL.monitor ? h.crowd ?? [] : null} onSay={(w) => { press(w); setMap(false); }} onClose={() => { if (g.at === PANEL.monitor) press(SAY.close); setMap(false); }} />}</Live></Pop>
        </View>
      ) : null}
      {table && g ? (
        <View style={wide ? { position: 'absolute', right: insets.right, top: insets.top + 6, bottom: 0, width: talkW } : { position: 'absolute', left: 0, right: 0, bottom: 0, height: talkH }}>
          <Live store={store} keys={MEETING}>{(h) => <Meeting g={h} name={name} people={people} stamp={options.stamp} motion={motion} bottom={Math.max(insets.bottom, 8) + 4} big={options.bigText} onSay={(w) => press(w)} onChat={talks ? () => setChat(true) : undefined} />}</Live>
        </View>
      ) : null}
      {ph === 'eject' && g ? <Ejected g={g} name={name} motion={motion} bottom={bottom + 20} /> : null}
      {call && play && !panel ? (
        <View style={[styles.over, { top: wide ? '30%' : '27%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]} accessibilityLiveRegion="polite">
              <Text variant="title" style={[styles.center, { color: call.color }]} numberOfLines={2} adjustsFontSizeToFit>{call.text}</Text>
              {call.line ? <Text variant="body" tone="secondary" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      <LiveHint store={store} text={hint} show={panel ? () => null : coach.show} big={options.bigText} />
      <Beat store={store} of={(h) => (h.ph === 'vote' && h.t <= 5 ? h.t : 0)} tell={() => audio.play('tick', { volume: 0.7 })} />
      <ArenaWait hud={{ status: hud.status, count: 0, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={t('arcade.starship.others')} motion={motion} />
      <ChatFrame visible={chat && table} title={t('arcade.starship.chat')} onClose={() => setChat(false)}><RoomChat roomId={snapshot.room.id} /></ChatFrame>
      {kit.sheet}
    </View>
  );
}

/** Something is broken: a red line that breathes. */
function Alert({ icon, text, motion }: { icon: IconName; text: string; motion: boolean }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const k = useSharedValue(1);
  useEffect(() => { if (motion) k.value = withRepeat(withTiming(0.62, { duration: 420 }), -1, true); else k.value = 1; }, [motion, k]);
  const look = useAnimatedStyle(() => ({ opacity: k.value }));
  return <Animated.View style={[styles.alert, look]} accessibilityLiveRegion="assertive" pointerEvents="none"><Icon name={icon} size={20} color={colors.background} /><Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.background, fontVariant: ['tabular-nums'] }}>{text}</Text></Animated.View>;
}

/** Crew or traitor: seen only on this phone. */
function Role({ g, at, name, bottom, motion, watching, seats, aside }: { /** On its side: the width of the right part the card fills, so that it does not cover the player. */ aside: number; g: Pick<StarshipHud, 'role' | 'mates'> & { skill?: number }; at: (typeof PLACE_IDS)[number]; name(n: number): string; bottom: number; motion: boolean; watching: boolean; seats: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const bad = g.role === 1;
  const trade = watching || bad ? undefined : SKILLS[g.skill ?? 0];
  const c = watching ? colors.info : bad ? colors.danger : colors.primary;
  return (
    <View style={[styles.over, aside ? { left: 'auto', right: 0, width: aside, top: 0, bottom: 0, justifyContent: 'center' } : { left: 0, right: 0, bottom }]} pointerEvents="none">
      <Pop delay={650} still={!motion} style={{ alignSelf: 'stretch', alignItems: 'center' }}>
        <View style={[styles.role, { position: 'relative', left: 0, right: 0, marginHorizontal: 14, borderColor: c }]} accessibilityLiveRegion="assertive">
          <Icon name={watching ? 'eye' : bad ? 'snow' : 'construct'} size={34} color={c} />
          <Text variant="captionStrong" tone="secondary" style={styles.center}>{t(`arcade.starship.at.${at}.name`)}</Text>
          <Text variant="title" style={[styles.center, { color: c, fontSize: 28, lineHeight: 34 }]} numberOfLines={1} adjustsFontSizeToFit>{t(watching ? 'arcade.starship.watchTitle' : bad ? 'arcade.starship.roleTraitor' : 'arcade.starship.roleCrew')}</Text>
          <Text variant="body" tone="secondary" style={styles.center}>{t(watching ? 'arcade.starship.watchLine' : bad ? 'arcade.starship.goalTraitor' : 'arcade.starship.goalCrew')}</Text>
          {trade && trade !== 'none' ? (
            <View style={styles.trade}>
              <Icon name={trade === 'mechanic' ? 'lock-closed' : trade === 'nurse' ? 'medkit' : 'eye'} size={26} color={colors.success} />
              <View style={{ flex: 1, minWidth: 0 }}><Text variant="bodyStrong" style={{ color: colors.success }}>{t(`arcade.starship.skill.${trade}`)}</Text><Text variant="caption" tone="secondary">{t(`arcade.starship.skillLine.${trade}`)}</Text></View>
            </View>
          ) : null}
          {bad ? <Text variant="caption" tone="secondary" style={styles.center}>{t('arcade.starship.tricks')}</Text> : null}
          {bad && g.mates.length > 0 ? <Text variant="bodyStrong" style={[styles.center, { color: colors.danger }]}>{t('arcade.starship.mate', { name: g.mates.map(name).join(', ') })}</Text> : <Text variant="captionStrong" tone="secondary" style={styles.center}>{t('arcade.starship.headcount', { n: seats })}</Text>}
        </View>
      </Pop>
    </View>
  );
}

/** Who has just left, and what they were, if the room wants to know it. */
function Ejected({ g, name, motion, bottom }: { g: Pick<StarshipHud, 'leaves' | 'me' | 'reveal'>; name(n: number): string; motion: boolean; bottom: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const you = g.leaves === g.me;
  const who = name(g.leaves);
  const text = g.reveal === -1 ? t(you ? 'arcade.starship.outYou' : 'arcade.starship.outUnknown', { name: who })
    : g.reveal === 1 ? t(you ? 'arcade.starship.outYouBad' : 'arcade.starship.outBad', { name: who }) : t(you ? 'arcade.starship.outYouGood' : 'arcade.starship.outGood', { name: who });
  const c = g.reveal === 1 ? colors.success : g.reveal === 0 ? colors.warning : colors.text;
  return (
    <View style={[styles.over, { bottom }]} pointerEvents="none">
      <Pop delay={1700} still={!motion}><View style={[styles.sign, { borderColor: c }]} accessibilityLiveRegion="assertive"><Text variant="title" style={[styles.center, { color: c }]} numberOfLines={3} adjustsFontSizeToFit>{text}</Text></View></Pop>
    </View>
  );
}

export function StarshipResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  if (!r?.stats.traitor) return null;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.starship.${BOTS[n % 8]!}`); };
  const bad = (r.side ?? []).some((i) => r.stats.traitor![i] === 1);
  return (
    <View style={{ gap: 10, alignSelf: 'stretch' }}>
      <Text variant="heading" style={[styles.center, { color: bad ? colors.danger : colors.primaryInk }]}>{t(bad ? 'arcade.starship.traitorWon' : 'arcade.starship.crewWon')}</Text>
      <View style={styles.table}>
        <View style={styles.line}>
          <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('arcade.starship.colPlayer')}</Text>
          {(['colJobs', 'colFroze', 'colVotes'] as const).map((k) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.starship.${k}`)}</Text>)}
        </View>
        {r.score.map((_, i) => i).sort((a, b) => r.score[b]! - r.score[a]!).map((i) => {
          const traitor = r.stats.traitor![i] === 1;
          return (
            <View key={i} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(i)}, ${t(traitor ? 'arcade.starship.roleTraitor' : 'arcade.starship.roleCrew')}, ${t('arcade.starship.colJobs')} ${r.stats.jobs?.[i] ?? 0}, ${t('arcade.starship.colFroze')} ${r.stats.froze?.[i] ?? 0}, ${t('arcade.starship.colVotes')} ${r.stats.good?.[i] ?? 0}`}>
              <View style={[styles.dot, { backgroundColor: SEAT_COLORS[i % 8] }]} />
              <View style={{ flex: 1, minWidth: 0 }}><Text variant="bodyStrong" numberOfLines={1} style={traitor ? { color: colors.danger } : null}>{name(i)}</Text><Text variant="caption" tone="secondary" numberOfLines={1}>{t(traitor ? 'arcade.starship.traitor' : 'arcade.starship.crew')}{r.stats.out?.[i] ? ` · ${t(r.stats.out[i] === 1 ? 'arcade.starship.frozen' : 'arcade.starship.gone')}` : ''}</Text></View>
              <Text variant="body" style={styles.cell}>{traitor ? '–' : r.stats.jobs?.[i] ?? 0}</Text>
              <Text variant="body" style={styles.cell}>{traitor ? r.stats.froze?.[i] ?? 0 : '–'}</Text>
              <Text variant="body" style={styles.cell}>{traitor ? '–' : r.stats.good?.[i] ?? 0}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
