import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';
import { useTryingSlot } from '@/features/rewards';
import { Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { AimButton } from '../../kit/arena/AimButton';
import { ArenaClock } from '../../kit/arena/ArenaCards';
import { HoldButton } from '../../kit/arena/HoldButton';
import { KeySpot, StickSpot } from '../../kit/arena/KeySpot';
import { Beat, Live, LiveHint, PartyWait } from '../../kit/arena/Live';
import { useKeyPlaces } from '../../kit/arena/useKeyPlaces';
import type { ArenaView } from '../../kit/arena/referee';
import type { ArenaSettings, Input } from '../../kit/arena/types';
import { useParty, type PartyScene } from '../../kit/arena/useParty';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { pressed, pushed, told, type CoachStep } from '../../kit/arena/coach';
import { NameTags, useNameTags } from '../../kit/arena/NameTags';
import { useCoach } from '../../kit/arena/useCoach';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useOptionsRead } from '../../kit/useGameOptions';
import { useTurned } from '../../kit/orientation';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { BTN, dodgeballSim, teamsFor, type View as SimView } from './engine/sim';
import { dodgeballKit } from './kit';
import { dodgeballKeys } from './keys';
import { PLACE_IDS, placeIn, waveSoon } from './engine/places';
import { TEAMS, TEAM_INK, lookOf } from './skins';
import { digest, ranking, type DodgeballHud } from './view/hud';
import { buildDodgeball, type DodgeballScene, type Moment } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0, gap: 6 },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 24, paddingVertical: 9, borderRadius: 24, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.88), borderWidth: 3, maxWidth: 440 },
  points: { paddingHorizontal: 14, paddingVertical: 3, borderRadius: 18, backgroundColor: withAlpha(t.colors.background, 0.82) },
  strip: { alignItems: 'center' as const },
  hint: { paddingHorizontal: 12, paddingVertical: 3, borderRadius: 12, overflow: 'hidden' as const, color: t.colors.text, backgroundColor: withAlpha(t.colors.background, 0.7) },
  center: { textAlign: 'center' as const },
  sides: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 8, paddingHorizontal: 12 },
  side: { flex: 1, maxWidth: 230, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, minHeight: 36, paddingHorizontal: 11, borderRadius: 18, borderWidth: 2, backgroundColor: withAlpha(t.colors.background, 0.8) },
  dots: { flex: 1, flexDirection: 'row' as const, gap: 3 },
  wins: { flexDirection: 'row' as const, gap: 2 },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingVertical: 8 },
  cell: { width: 48, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dot: { width: 14, height: 14, borderRadius: 7 },
});

/** What the first match teaches. */
/** The balls with a trick by their number (`TRICK`). */
const TRICKS = ['boomerang', 'twin', 'heavy', 'bouncer'] as const;
const COACH: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1200 }, { key: 'throw', done: (i, b) => ((b?.[2] ?? 0) & BTN.main) !== 0 && (i[2]! & BTN.main) === 0 }, told('catch'), { key: 'dodge', done: (i, b) => pressed(2, BTN.jump)(i, b) || pressed(2, BTN.slide)(i, b) }];

/** Names of the players the computer plays. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;
/** The numbers on the shirts, by seat. */
const NUMBERS = [7, 9, 3, 5, 8, 2, 4, 6] as const;

/** Stick, buttons and the pull of the throwing thumb. A short tap still counts for a few steps, so that nothing is lost between two pictures. */
function useControls(on: boolean, team: number) {
  const ref = useRef({ x: 0, z: 0, ax: 0, az: 0, aimUntil: 0, held: 0, until: new Map<number, number>(), wasd: new Set<string>() });
  const press = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 110); } else k.held &= ~bit;
  }, []);
  const read = useCallback((): Input => {
    const k = ref.current;
    const now = Date.now();
    let b = k.held;
    for (const [bit, until] of k.until) if (until > now) b |= bit; else k.until.delete(bit);
    let [x, z] = [k.x, k.z];
    if (k.wasd.size) {
      const h = (...c: string[]) => (c.some((v) => k.wasd.has(v)) ? 1 : 0);
      x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'); // i18n-ignore: key codes
      z = h('KeyS', 'ArrowDown') - h('KeyW', 'ArrowUp'); // i18n-ignore: key codes
      const l = Math.hypot(x, z) || 1;
      x /= l; z /= l;
    }
    // the aim outlives the finger for a moment: the throw starts when the button is let go
    const aim = k.held & BTN.main || now < k.aimUntil;
    const s = team === 1 ? -100 : 100;
    return [Math.round(x * s), Math.round(z * s), b, aim ? Math.round(k.ax * s) : 0, aim ? Math.round(k.az * s) : 0].map((v) => v + 0) as unknown as Input;
  }, [team]);
  // With a keyboard: arrows or WASD run, space catches, charges and throws, E passes or calls, Shift slides, C jumps, Q lets a charged throw go.
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { Space: BTN.main, KeyE: BTN.pass, ShiftLeft: BTN.slide, ShiftRight: BTN.slide, KeyC: BTN.jump, KeyQ: BTN.drop };
    const move = /^(Arrow|Key[WASD]$)/;
    const key = (down: boolean) => (e: KeyboardEvent) => {
      const k = ref.current;
      if (move.test(e.code)) { e.preventDefault(); if (down) k.wasd.add(e.code); else k.wasd.delete(e.code); return; }
      const b = map[e.code];
      if (b === undefined) return;
      e.preventDefault();
      if (!e.repeat) press(b, down);
    };
    const [d, u] = [key(true), key(false)];
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    const k = ref.current;
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); k.wasd.clear(); };
  }, [on, press]);
  return useMemo(() => ({
    press, read,
    stick: (x: number, z: number) => { ref.current.x = x; ref.current.z = z; },
    main: (down: boolean, x: number, y: number) => { const k = ref.current; k.ax = x; k.az = y; if (down) { if (!(k.held & BTN.main)) press(BTN.main, true); } else { k.aimUntil = Date.now() + 260; press(BTN.main, false); } },
  }), [press, read]);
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

/** The own trail travels to the other phones with the first word to the server: first the settings, then the hall. */
/** What the view itself follows; everything else has a part of its own (`kit/arena/Live.tsx`). */
type Calm = Pick<DodgeballHud, 'ph' | 'round' | 'wins' | 'need' | 'up' | 'team' | 'count'> & { own: { out: boolean } | null };
const coarse = (h: DodgeballHud): unknown => [h.ph, h.round, h.wins, h.need, h.up, h.team, h.count, h.own?.out];

export function DodgeballView(props: GameViewProps) {
  const ready = useOptionsRead('dodgeball');
  const styles = useStyles(createStyles);
  return ready ? <Match {...props} /> : <View style={styles.root} />;
}

/** In the store's fitting room: trail and hit are seen at once, again and again, instead of when somebody throws. Changes only the picture. */
function showing(f: PartyScene<SimView> | null, slot: string): PartyScene<SimView> | null {
  if (!f || (slot !== 'trail' && slot !== 'burst' && slot !== 'ball' && slot !== 'glove')) return f;
  const { v } = f;
  const me = Math.max(0, v.me);
  const s = (Date.now() / 1000) % 1.6;
  const z = 7.5 - s * 12;
  const ball = { x: 1.1 - s * 0.9, y: Math.max(0.2, 1.5 + s * 1.4 - s * s * 2), z, vx: -0.9, vy: 0, vz: -12, s: 2 as const, by: me, to: -1, p: 1, c: 0 as const, n: 1, a: 0, q: 0 };
  if (slot === 'ball') return { ...f, v: { ...v, balls: [{ ...ball, x: 0.5, y: 1.35, z: 6.4, vx: 0, vz: 0, s: 0 as const, p: 0 }, ...v.balls.slice(1)] } };
  const k = Math.floor(Date.now() / 1600);
  if (slot === 'glove') return { ...f, v: { ...v, ph: 'play', ev: s > 0.5 ? [[v.k + 1e6 + k, 'catch', me, 0.5, 1.35, 5.6, 1, -1]] : v.ev.map((e) => e) } };
  return { ...f, v: { ...v, ph: 'play', balls: [ball, ...v.balls.slice(1)], ev: slot === 'burst' && s > 1 ? [[v.k + 1e6 + k, 'hit', -1, 0.2, 1.2, -4.5, 0.8, me]] : v.ev.map((e) => e) } };
}

function Match({ snapshot: given, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // the store's fitting room gives the game only a part of the screen
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const wide = win.width > win.height;
  const trying = useTryingSlot('dodgeball');
  // on its side the settings are a view over the match, never a window of their own (kit/OverSheet.tsx)
  const kit = useMatchKit(dodgeballKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // the match turns the phone on its side; the picture is built once it has turned
  const settled = useTurned(options.hold === 'wide' && !fitting);
  const mineLook = lookOf(options.trail ?? 'team', options.burst ?? 'team', options.glove ?? 'team', options.number ?? 'white');
  // the court of this match: what the room chose, or drawn from the number of the match (against the computer: from a number of our own)
  const own_ = useRef(`solo-${Date.now()}`);
  const local = session.id === 'local';
  const place = useMemo(() => (fitting ? 0 : placeIn({ ...given.room.settings, match: local ? own_.current : session.id })), [fitting, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- a match never changes its court
  const snapshot = useMemo<RoomSnapshot>(() => (local ? { ...given, room: { ...given.room, settings: { ...given.room.settings, map: PLACE_IDS[place]! } } } : given), [given, local, place]);
  const { hud, frame, store, seats } = useParty(dodgeballSim, { snapshot, session, playing, act }, mineLook, digest, coarse);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.dodgeball.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g: Calm | null = hud.game;
  const over = hud.result;
  const team = useMemo(() => teamsFor(snapshot.room.settings as ArenaSettings, seats, session.players.length), [snapshot.room.settings, seats, session.players.length]);
  const myTeam = seat === -1 ? 0 : team[seat]!;
  const controls = useControls(seat !== -1 && hud.status === 'play', myTeam);
  const crew = useCrew(useMemo(() => Array.from({ length: 8 }, (_, i) => session.players[i]?.id ?? null), [session.players]), seats);

  const coach = useCoach('dodgeball', session.id === 'local' && !fitting && hud.game?.ph === 'play' && options.hints, COACH, insets.top + 130);
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<DodgeballScene | null>(null);
  const on = g !== null;
  const tags = useMemo(() => Array.from({ length: seats }, (_, i) => (!on ? null : { text: name(i), color: i === seat ? colors.text : TEAM_INK[team[i] === 1 ? 1 : 0] })), [seats, name, seat, colors, on, team]);
  const names = useNameTags(tags, { w: win.width, h: win.height, top: insets.top + 50, first: seat });
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const [plus, setPlus] = useState<{ k: string; n: number } | null>(null);
  const steps = useRef(0);
  const alone = useRef(0);
  const swell = useRef(false);

  const moment = ({ v, fresh }: Moment) => {
    const o = v.own;
    const near = (x: number, z: number) => (o ? Math.max(0.18, 1 - Math.hypot(x - o.x, z - o.z) / 16) : 0.55);
    for (const [k, kind, who, x, , z, n, other] of fresh) {
      const mine = who === v.me && who !== -1;
      const byMe = other === v.me && other !== -1;
      const id = `${kind}${k}-${who}`;
      if (kind === 'throw') { audio.play(n > 0.6 ? 'throwhigh' : 'throwlow', { volume: mine ? 0.9 : near(x, z) * 0.6, rate: 0.85 + n * 0.35 }); if (mine) feel(n > 0.6 ? 'hit' : 'tap'); }
      else if (kind === 'pass') { audio.play('throwlow', { volume: mine ? 0.6 : near(x, z) * 0.3, rate: 1.25 }); if (mine) feel('tap'); }
      else if (kind === 'got' || kind === 'pick') { if (mine) { audio.play('grab', { volume: 0.5, rate: 1.2 }); feel('pick'); const a = v.balls[o?.h ?? -1]?.a ?? 0; if (a > 0) { const trick = TRICKS[a - 1]!; setCall({ k: id, text: t(`arcade.dodgeball.trick.${trick}`), line: t(`arcade.dodgeball.trick.${trick}Line`), color: colors.info, hold: 1500 }); } } }
      else if (kind === 'hit') {
        audio.play('smack', { volume: mine || byMe ? 1 : near(x, z) * 0.8, rate: 0.92 + (1 - n) * 0.2 });
        audio.play('cheer', { volume: byMe ? 0.75 : 0.35 });
        if (mine) { feel('heavy'); setCall({ k: id, text: t('arcade.dodgeball.hitYou'), line: other >= 0 ? t('arcade.dodgeball.hitYouLine', { name: name(other) }) : undefined, color: colors.danger, hold: 1700 }); }
        else if (byMe) { feel('good'); setCall({ k: id, text: t('arcade.dodgeball.hitBy'), line: t('arcade.dodgeball.hitByLine', { name: name(who) }), color: colors.success, hold: 1200 }); setPlus({ k: id, n: 100 }); }
      } else if (kind === 'catch' || kind === 'perfect') {
        const top = kind === 'perfect';
        audio.play(top ? 'perfect' : 'grab', { volume: mine || byMe ? 1 : near(x, z) * 0.8 });
        audio.play('cheer', { volume: mine ? 0.8 : 0.4, rate: 1.08 });
        if (mine) { feel('good'); setCall({ k: id, text: t(top ? 'arcade.dodgeball.perfect' : 'arcade.dodgeball.caught'), line: other >= 0 ? t('arcade.dodgeball.caughtLine', { name: name(other) }) : undefined, color: colors.warning, hold: 1500 }); setPlus({ k: id, n: top ? 200 : 150 }); }
        else if (byMe) { feel('heavy'); setCall({ k: id, text: t('arcade.dodgeball.caughtYou'), line: t('arcade.dodgeball.caughtYouLine', { name: name(who) }), color: colors.danger, hold: 1700 }); }
      } else if (kind === 'near') { if (mine) { audio.play('nearby', { volume: 0.9 }); feel('tap'); setPlus({ k: id, n: 10 }); } }
      else if (kind === 'return' && who < 0) audio.play('throwlow', { volume: near(x, z) * 0.6, rate: 1.3 });
      else if (kind === 'shake') { audio.play('thud', { volume: near(x, z), rate: 0.62 }); if (near(x, z) > 0.6) feel('heavy'); }
      else if (kind === 'spring') audio.play('bounce', { volume: near(x, z) * 0.8, rate: 1.5 });
      else if (kind === 'tumble') { audio.play('skid', { volume: near(x, z) * 0.7, rate: 0.8 }); if (mine) { feel('heavy'); setCall({ k: id, text: t('arcade.dodgeball.tumble'), line: t('arcade.dodgeball.tumbleLine'), color: colors.warning, hold: 1000 }); } }
      else if (kind === 'breath') { audio.play('good', { volume: mine ? 0.9 : 0.4, rate: 0.9 }); if (mine) { feel('good'); setCall({ k: id, text: t('arcade.dodgeball.breath'), line: t('arcade.dodgeball.breathLine'), color: colors.warning, hold: 1900 }); } }
      else if (kind === 'return') { audio.play('good', { volume: mine ? 0.9 : 0.3 }); if (mine) { feel('good'); setCall({ k: id, text: t('arcade.dodgeball.backIn'), color: colors.success, hold: 1300 }); } }
      else if (kind === 'dead') audio.play('thud', { volume: near(x, z) * (0.35 + n * 0.4), rate: 1.05 });
      else if (kind === 'bounce') audio.play('bounce', { volume: Math.min(0.5, n * 0.1) * near(x, z) });
      else if (kind === 'slide') audio.play('skid', { volume: mine ? 0.7 : near(x, z) * 0.35 });
      else if (kind === 'jump') audio.play('jump', { volume: mine ? 0.45 : near(x, z) * 0.15 });
      else if (kind === 'cold') { if (mine) { audio.play('bad', { volume: 0.5 }); setCall({ k: id, text: t('arcade.dodgeball.cold'), line: t('arcade.dodgeball.coldLine'), color: colors.info, hold: 1500 }); } }
      else if (kind === 'late') { if (mine) { audio.play('bad', { volume: 0.7 }); setCall({ k: id, text: t('arcade.dodgeball.late'), line: t('arcade.dodgeball.lateLine'), color: colors.warning, hold: 1500 }); } }
      else if (kind === 'call') { if (!mine && o && o.h >= 0 && who >= 0 && v.team[who] === o.team) feel('tap'); }
      else if (kind === 'go') { audio.play('whistle', { volume: 0.8 }); feel('hit'); setCall({ k: id, text: t('arcade.dodgeball.go'), color: colors.success, hold: 800 }); }
      else if (kind === 'extra') { audio.play('buzzer', { volume: 0.6 }); setCall({ k: id, text: t('arcade.dodgeball.extra'), line: t('arcade.dodgeball.extraLine'), color: colors.warning, hold: 1800 }); }
      else if (kind === 'point') {
        audio.play('whistle', { volume: 0.7, rate: 0.92 });
        const good = o ? n === o.team : n >= 0;
        if (o && n >= 0) audio.play(good ? 'good' : 'bad', { volume: 0.7 });
        setCall({ k: id, text: n < 0 ? t('arcade.dodgeball.roundDraw') : t(n === 0 ? 'arcade.dodgeball.roundBlue' : 'arcade.dodgeball.roundRed'), line: t('arcade.dodgeball.roundScore', { blue: v.wins[0], red: v.wins[1] }), color: n < 0 ? colors.text : TEAM_INK[n === 0 ? 0 : 1], hold: 2600 });
      }
    }
    // the sea draws back: one warning a wave
    const soon = v.ph === 'play' && PLACE_IDS[place] === 'beach' && waveSoon(v.k);
    if (soon && !swell.current) { audio.play('throwlow', { volume: 0.7, rate: 0.55 }); setCall({ k: `wave${v.k}`, text: t('arcade.dodgeball.wave'), color: colors.info, hold: 1100 }); }
    swell.current = soon;
    if (!o || v.ph !== 'play') return;
    // the last one standing of my team
    if (o.m < 4 && alone.current !== v.round && v.men.filter((m, i) => v.team[i] === o.team && m.m < 4).length === 1 && v.team.filter((x) => x === o.team).length > 1) { alone.current = v.round; feel('heavy'); setCall({ k: `alone${v.round}`, text: t('arcade.dodgeball.alone'), line: t('arcade.dodgeball.aloneLine'), color: colors.warning, hold: 1700 }); }
    if (v.k < steps.current) steps.current = v.k;
    if (o.m === 1 && v.k - steps.current >= 9) { steps.current = v.k; audio.play('footstep', { volume: 0.2, rate: 0.98 + Math.random() * 0.2 }); }
  };
  const looks = useMemo(() => { const l = [...hud.looks]; if (seat >= 0) { while (l.length <= seat) l.push(''); l[seat] = mineLook; } return l; }, [hud.looks, seat, mineLook]);
  const live = useRef({ frame, moment, read: controls.read, looks, put: names.put });
  live.current = { frame: trying ? (dt, input) => showing(frame(dt, input), trying) : frame, moment, read: () => coach.see(controls.read()), looks, put: names.put };

  const winners = useMemo(() => (over ? over.side ?? [] : null), [over]);
  useEffect(() => {
    if (!winners) return;
    const good = seat === -1 || winners.length === 0 || winners.includes(seat);
    audio.play(good ? 'win' : 'lose');
    feel(good ? 'good' : 'heavy');
    setCall(null);
    scene.current?.finale(winners);
  }, [winners]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useRef(winners);
  shown.current = winners;
  const onReady = useCallback((s: StageScene) => { scene.current = s as DodgeballScene; if (shown.current) scene.current.finale(shown.current); stage.current?.wake(); }, []);
  const shape = [options.camera, options.timing, options.shake, options.flash, options.ball ?? 'classic', options.floor ?? 'maple', options.light ?? 'arena', place, motion, crew !== null].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [camera, timing, shake, flash, ball, floor, light, at] = shape.split('|') as [string, string, string, string, string, string, string, string];
    return buildDodgeball(renderer, quality, { camera, timing: timing === 'true', shake: shake === 'true', flash: flash === 'true', motion, ball, floor, light, place: Number(at), mine: seat, crew: crew ?? [], numbers: NUMBERS, team }, {
      frame: (dt, input) => live.current.frame(dt, input), input: () => live.current.read(), moment: (m) => live.current.moment(m), tags: (at) => live.current.put(at), looks: () => live.current.looks,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the players are fixed once they are known (`shape`)
  }, [shape, motion]);

  const own = seat !== -1 ? g?.own ?? null : null;
  const teamName = (n: number) => t(n === 0 ? 'arcade.dodgeball.blue' : 'arcade.dodgeball.red');
  const title = over ? (!winners?.length ? t('games.results.draw') : winners.includes(seat) ? t('arcade.dodgeball.youWon') : t(team[winners[0]!] === 0 ? 'arcade.dodgeball.blueWon' : 'arcade.dodgeball.redWon'))
    : !g ? t('arcade.dodgeball.title') : t('arcade.dodgeball.roundOf', { n: g.round, most: g.need * 2 - 1 });
  const line = (g: DodgeballHud): string | null => over || !options.hints ? null
    : seat === -1 ? t('arcade.dodgeball.watch')
    : g.ph === 'count' ? t(myTeam === 0 ? 'arcade.dodgeball.youBlue' : 'arcade.dodgeball.youRed')
    : g.ph !== 'play' || !g.own ? null
    : g.own.out ? t('arcade.dodgeball.hintOut')
    : g.own.ball ? (g.own.hurry > 0 ? t('arcade.dodgeball.hintHurry', { count: g.own.hurry }) : g.own.cold ? t('arcade.dodgeball.hintCold') : t('arcade.dodgeball.hintBall'))
    : t('arcade.dodgeball.hint');

  const desk = useKeyPlaces('dodgeball', dodgeballKeys, win, insets, options);
  const u = desk.ground.u;
  const side = Math.max(insets.left, insets.right, 14);
  const bottom = Math.max(insets.bottom, 12) + 8;
  const buttons = !!own && !over && g?.ph !== 'over' && !own.out;
  const pads = own && buttons ? (
    <Live store={store} keys={['own']}>{({ own }) => { const charging = own?.charging === true; return own ? (
    <>
      <KeySpot at={desk.at.pass}>
        {charging
          ? <HoldButton icon="close" label={t('arcade.dodgeball.drop')} name={t('arcade.dodgeball.dropName')} size={desk.at.pass!} color={colors.danger} ink={colors.background} onChange={(d) => controls.press(BTN.drop, d)} />
          : <HoldButton icon={own.ball ? 'swap-horizontal' : 'megaphone'} label={t(own.ball ? 'arcade.dodgeball.pass' : 'arcade.dodgeball.callShort')} name={t(own.ball ? 'arcade.dodgeball.passName' : 'arcade.dodgeball.callName')} size={desk.at.pass!} color={own.calling ? colors.info : colors.surfaceRaised} ink={own.calling ? colors.background : colors.text} dim={own.calling} onChange={(d) => controls.press(BTN.pass, d)} />}
      </KeySpot>
      <KeySpot at={desk.at.jump}><HoldButton icon="arrow-up" label={t('arcade.dodgeball.jump')} name={t('arcade.dodgeball.jumpName')} size={desk.at.jump!} color={colors.surfaceRaised} ink={colors.text} onChange={(d) => controls.press(BTN.jump, d)} /></KeySpot>
      <KeySpot at={desk.at.slide}><HoldButton icon="arrow-down" label={t('arcade.dodgeball.slide')} name={t('arcade.dodgeball.slideName')} size={desk.at.slide!} color={colors.surfaceRaised} ink={colors.text} fill={own.slide < 1 ? own.slide : undefined} dim={own.slide < 1} onChange={(d) => controls.press(BTN.slide, d)} /></KeySpot>
      <KeySpot at={desk.at.main}>
        <AimButton icon={own.ball ? 'flame' : 'hand-left'} label={t(own.ball ? 'arcade.dodgeball.throw' : 'arcade.dodgeball.catch')} name={t(own.ball ? 'arcade.dodgeball.throwName' : 'arcade.dodgeball.catchName')} size={desk.at.main!.w} aims={own.ball} color={own.ball ? (own.cold ? colors.surfaceRaised : colors.primary) : colors.success} ink={own.ball && own.cold ? colors.text : own.ball ? colors.onPrimary : colors.background}
          fill={own.ball ? (charging ? own.charge : undefined) : own.guard < 1 ? own.guard : undefined} dim={!own.ball && own.guard < 1} onChange={controls.main} />
      </KeySpot>
    </>
    ) : null; }}</Live>
  ) : null;

  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSpace((s) => (s?.width === width && s.height === height ? s : { width, height })); }}>
      <View style={styles.fill}>
        {crew && settled ? <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.dodgeball.sceneLabel')} onReady={onReady} lively /> : null}
      </View>
      {fitting ? null : <StatusBar hidden={wide} />}
      {options.names && g && !over ? <NameTags tags={tags} places={names.places} w={win.width} h={win.height} /> : null}
      {buttons ? (
        <View style={styles.fill} pointerEvents="box-none">
          <StickSpot desk={desk} fixed={options.stick === 'fixed'} label={t('arcade.dodgeball.stick')} onChange={controls.stick} />
          {pads}
        </View>
      ) : null}
      <View style={[styles.top, wide ? { paddingHorizontal: Math.max(insets.left, insets.right) } : null]} pointerEvents="box-none">
        <View><MatchTop float title={over ? (wide ? t('arcade.arena.finished') : title) : g ? t('arcade.dodgeball.roundShort', { n: g.round }) : title} line={wide || !over ? null : t('arcade.arena.finished')} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over || !g || g.ph !== 'play' ? undefined : <Live store={store} keys={['left']}>{(h) => (h.left > 0 ? <ArenaClock hud={{ left: h.left }} /> : <Text variant="captionStrong" style={{ color: colors.warning }}>{t('arcade.dodgeball.extraShort')}</Text>)}</Live>} /></View>
        {g ? <View style={wide ? { position: 'absolute', left: side + 146, right: side + 212, top: insets.top + 12 } : null} pointerEvents="none"><Sides g={g} small={wide && win.width - side * 2 < 780} name={teamName} own={seat === -1 ? -1 : myTeam} /></View> : null}
        {wide && over ? <View style={styles.strip} pointerEvents="none"><Text variant={over ? 'heading' : 'caption'} style={styles.hint} numberOfLines={1}>{title}</Text></View> : null}
        <View pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over && seat === -1} /></View>
      </View>
      <LiveHint store={store} text={line} show={coach.show} big={options.bigText} />
      <PartyWait store={store} hud={hud} count={(h) => h.count} other={t('arcade.dodgeball.others')} motion={motion} />
      <Beat store={store} of={(h) => h.count} tell={(n) => { audio.play('tick', { rate: 1 + (3 - n) * 0.12 }); feel('tap'); }} />
      <Beat store={store} of={(h) => (!over && h.ph === 'play' && h.left <= 10 ? h.left : 0)} tell={() => audio.play('tick', { volume: 0.6 })} />
      {call && !over && !g?.count ? (
        <View style={[styles.over, { top: wide ? '27%' : '23%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]} accessibilityLiveRegion="polite">
              <Text variant="title" style={[styles.center, { color: call.color }]} numberOfLines={2} adjustsFontSizeToFit>{call.text}</Text>
              {call.line ? <Text variant="body" tone="secondary" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {plus && !over ? (
        <View style={[styles.over, { top: wide ? '52%' : '54%' }]} pointerEvents="none">
          <Pop k={plus.k} hold={700} still={!motion}><View style={styles.points}><Text variant="title" style={{ color: colors.warning }}>{t('arcade.dodgeball.plus', { n: plus.n })}</Text></View></Pop>
        </View>
      ) : null}
      {kit.sheet}
    </View>
  );
}

/** Both teams: who still stands, and the rounds won. */
function Sides({ g, name, own, small }: { g: Calm; name(n: number): string; own: number; small: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.sides} pointerEvents="none">
      {[0, 1].map((n) => {
        const men = g.up.filter((_, i) => g.team[i] === n);
        const left = men.filter(Boolean).length;
        const wins = g.wins[n as 0 | 1];
        return (
          <View key={n} style={[styles.side, { borderColor: TEAMS[n as 0 | 1] }, n === 1 ? { flexDirection: 'row-reverse' } : null]} accessible accessibilityLabel={`${name(n)}, ${t('arcade.dodgeball.standing', { count: left })}, ${t('arcade.dodgeball.rounds', { count: wins })}`}>
            <Text variant="captionStrong" numberOfLines={1} style={{ color: TEAM_INK[n as 0 | 1], textDecorationLine: own === n ? 'underline' : 'none' }}>{name(n)}</Text>
            <View style={[styles.dots, n === 1 ? { flexDirection: 'row-reverse' } : null]}>{men.map((_, i) => <View key={i} style={{ width: small ? 9 : 12, height: small ? 9 : 12, borderRadius: 6, borderWidth: 2, borderColor: i < left ? TEAM_INK[n as 0 | 1] : withAlpha(colors.text, 0.35), backgroundColor: i < left ? TEAMS[n as 0 | 1] : 'transparent' }} />)}</View>
            <View style={styles.wins}>{Array.from({ length: g.need }, (_, i) => <Icon key={i} name={i < wins ? 'star' : 'star-outline'} size={small ? 12 : 16} color={i < wins ? colors.primary : withAlpha(colors.text, 0.45)} />)}</View>
          </View>
        );
      })}
    </View>
  );
}

export function DodgeballResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  if (!r?.stats.hits) return null;
  const teams = teamsFor(snapshot.room.settings as ArenaSettings, r.score.length, session.players.length);
  const team = (i: number) => teams[i] ?? 0;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.dodgeball.${BOTS[n % 8]!}`); };
  const won = r.side?.length ? team(r.side[0]!) : -1;
  const rounds = [0, 1].map((n) => r.stats.rounds?.[r.score.findIndex((_, i) => team(i) === n)] ?? 0);
  const cols = [['hits', 'colHits'], ['catches', 'colCatches'], ['dodges', 'colDodges']] as const;
  return (
    <View style={{ gap: 10, alignSelf: 'stretch' }}>
      <Text variant="heading" style={[styles.center, { color: won === -1 ? colors.text : TEAM_INK[won === 1 ? 1 : 0] }]}>{won === -1 ? t('games.results.draw') : t(won === 0 ? 'arcade.dodgeball.blueWon' : 'arcade.dodgeball.redWon')}</Text>
      <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.dodgeball.roundScore', { blue: rounds[0]!, red: rounds[1]! })}</Text>
      <View style={styles.table}>
        <View style={styles.line}>
          <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('arcade.dodgeball.colPlayer')}</Text>
          {cols.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.dodgeball.${label}`)}</Text>)}
          <Text variant="caption" tone="secondary" style={styles.cell}>{t('arcade.dodgeball.colPoints')}</Text>
        </View>
        {ranking(r.score).map((s) => (
          <View key={s} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(s)}, ${t('arcade.dodgeball.pointsOf', { count: r.score[s]! })}, ${cols.map(([k, label]) => `${t(`arcade.dodgeball.${label}`)} ${r.stats[k]?.[s] ?? 0}`).join(', ')}`}>
            <View style={[styles.dot, { backgroundColor: TEAMS[team(s) === 1 ? 1 : 0] }]} />
            <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(s)}</Text>
            {cols.map(([k]) => <Text key={k} variant="body" style={styles.cell}>{r.stats[k]?.[s] ?? 0}</Text>)}
            <Text variant="bodyStrong" style={styles.cell}>{r.score[s]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
