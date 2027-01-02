import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';
import { useTryingSlot } from '@/features/rewards';
import { Icon, IconButton, Text, type IconName } from '@/shared/components';

import { StageClose } from '../../components/StageClose';
import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { DeskButtons } from '../../kit/talk/DeskButtons';
import { ArenaClock } from '../../kit/arena/ArenaCards';
import { HoldButton } from '../../kit/arena/HoldButton';
import { KeySpot, StickSpot } from '../../kit/arena/KeySpot';
import { Beat, Live, PartyWait, quiet, type Quiet } from '../../kit/arena/Live';
import { useKeyPlaces } from '../../kit/arena/useKeyPlaces';
import type { ArenaView } from '../../kit/arena/referee';
import { useParty, type PartyScene } from '../../kit/arena/useParty';
import { MatchTop } from '../../kit/MatchTop';
import { useTurned } from '../../kit/orientation';
import { Pop } from '../../kit/Pop';
import { pressed, pushed, told, type CoachStep } from '../../kit/arena/coach';
import { NameTags, useNameTags } from '../../kit/arena/NameTags';
import { useCoach } from '../../kit/arena/useCoach';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useOptionsRead } from '../../kit/useGameOptions';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { nestMid, tileX, tileZ } from './engine/course';
import { EYE, LANE, TAIL, WALL } from './engine/drakes';
import { BTN, MOST, dragonSim, type View as SimView } from './engine/sim';
import { dragonKit } from './kit';
import { dragonKeys } from './keys';
import { SEAT_COLORS } from './skins';
import { digest, ranking, type DragonHud } from './view/hud';
import { buildDragon, type DragonScene, type Moment } from './view/scene';

/** In a room the microphone hangs on the left edge (`VoiceDock`): the list of players begins beside it. */
const MIC = 46;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0, gap: 6 },
  strip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 12 },
  bar: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 8 },
  end: { flex: 1, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  middle: { alignItems: 'center' as const, gap: 5, maxWidth: '46%' as const },
  word: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14, backgroundColor: withAlpha(t.colors.background, 0.78) },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, paddingHorizontal: 10, minHeight: 32, borderRadius: 16, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: withAlpha(t.colors.background, 0.8) },
  ladder: { position: 'absolute' as const, gap: 3 },
  rung: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, height: 24, paddingLeft: 4, paddingRight: 8, borderRadius: 12, backgroundColor: withAlpha(t.colors.background, 0.68), borderWidth: 1.5, borderColor: 'transparent' as const },
  number: { width: 17, height: 17, borderRadius: 9, alignItems: 'center' as const, justifyContent: 'center' as const },
  track: { width: 44, height: 5, borderRadius: 3, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.text, 0.24) },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 22, paddingVertical: 9, borderRadius: 20, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.88), borderWidth: 2.5 },
  alarm: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 9, paddingHorizontal: 18, minHeight: 44, borderRadius: 22, backgroundColor: t.colors.danger },
  view: { borderRadius: 40, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.78) },
  center: { textAlign: 'center' as const },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 8 },
  cell: { width: 62, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
  dot: { width: 14, height: 14, borderRadius: 7 },
});

/** What the first match teaches. */
const COACH: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1000 }, { key: 'jump', done: (i) => (i[2]! & BTN.jump) !== 0, hold: 500 }, told('fake'), { key: 'push', done: pressed(2, BTN.push) }];

/** Names of the players the computer plays. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;
const ALARMS: Readonly<Record<number, { icon: IconName; text: 'lane' | 'wall' | 'tail' | 'nest' }>> = { [LANE]: { icon: 'flame', text: 'lane' }, [WALL]: { icon: 'flame', text: 'wall' }, [TAIL]: { icon: 'arrow-up', text: 'tail' }, [EYE]: { icon: 'flame', text: 'nest' } };

/** Stick and two buttons. A short tap still counts for a few steps, so that nothing is lost between two pictures. */
function useControls(on: boolean) {
  const ref = useRef({ x: 0, z: 0, held: 0, until: new Map<number, number>(), wasd: new Set<string>() });
  const press = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 90); } else k.held &= ~bit;
  }, []);
  const read = useCallback((): [number, number, number] => {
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
    return [Math.round(x * 100), Math.round(z * 100), b];
  }, []);
  const stick = useCallback((x: number, z: number) => { ref.current.x = x; ref.current.z = z; }, []);
  // with a keyboard: arrows or WASD, space jumps, E or Shift pushes
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { Space: BTN.jump, KeyE: BTN.push, ShiftLeft: BTN.push, ShiftRight: BTN.push };
    const move = /^(Arrow|Key[WASD]$)/;
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (move.test(e.code)) { e.preventDefault(); if (down) ref.current.wasd.add(e.code); else ref.current.wasd.delete(e.code); return; }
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
  return useMemo(() => ({ press, read, stick }), [press, read, stick]);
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

/** In the store's fitting room the egg is looked at from the nest: the player stands there. Changes only the picture. */
function showing(f: PartyScene<SimView> | null, slot: string): PartyScene<SimView> | null {
  if (!f || slot !== 'egg' || f.v.me < 0 || !f.v.own || f.v.ph !== 'play') return f;
  const { v } = f;
  const at = [-1.6, nestMid(v.rows) + 3.1, 2.7] as const;
  return { ...f, v: { ...v, own: { ...v.own!, x: at[0], z: at[1], y: 0, m: 0, vx: 0, vz: 0, out: 0 } }, at: f.at.map((a, i) => (i === v.me ? at : a)) };
}

/** What the view itself follows; everything else has a part of its own (`kit/arena/Live.tsx`). */
const QUIET = ['ph', 'order', 'me', 'place', 'out', 'alarm'] as const;
const coarse = quiet<DragonHud>(QUIET);

export function DragonView({ snapshot, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // the store's fitting room gives the game only a part of the screen
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const trying = useTryingSlot('dragon');
  const wide = win.width > win.height * 1.05;
  // on its side the settings are a view over the match, never a window of their own (kit/OverSheet.tsx)
  const kit = useMatchKit(dragonKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // the match turns the phone on its side; the picture is built once it has turned
  const read = useOptionsRead('dragon');
  const settled = useTurned(!read ? null : options.hold === 'wide' && !fitting);
  const { hud, frame, store, seats } = useParty(dragonSim, { snapshot, session, playing, act }, '', digest, coarse);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.dragon.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g: Quiet<DragonHud, typeof QUIET> | null = hud.game;
  const over = hud.result;
  const own = seat !== -1 && !!g;
  const controls = useControls(seat !== -1 && hud.status === 'play');
  const crew = useCrew(useMemo(() => Array.from({ length: MOST }, (_, i) => session.players[i]?.id ?? null), [session.players]), seats);
  const rows = Number(snapshot.room.settings.rows) || 12;

  const coach = useCoach('dragon', session.id === 'local' && !fitting && hud.game?.ph === 'play' && options.hints, COACH, insets.top + 104);
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<DragonScene | null>(null);
  const tags = useMemo(() => Array.from({ length: seats }, (_, i) => ({ text: name(i), color: i === seat ? colors.text : SEAT_COLORS[i % 8]! })), [seats, name, seat, colors]);
  const names = useNameTags(tags, { w: win.width, h: win.height, top: insets.top + 50, first: seat });
  const [aside, setAside] = useState(false);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const steps = useRef(0);
  const air = useRef(false);

  const moment = ({ v, fresh, tags }: Moment) => {
    names.put(tags);
    const away = Math.abs(scene.current?.turned() ?? 0) > 6;
    if (away !== aside) setAside(away);
    const o = v.own;
    const near = (x: number, z: number) => (o ? Math.max(0.08, 1 - Math.hypot(x - o.x, z - o.z) / 14) : 0.5);
    for (const [k, kind, who, x, z, n] of fresh) {
      const mine = who === v.me && who !== -1;
      const p = who >= 0 ? v.men[who] : undefined;
      const at = p ? near(p.x, p.z) : 0.5;
      if (kind === 'crack') { audio.play('crack', { volume: mine ? 1 : at * 0.6 }); if (mine) feel('hit'); }
      else if (kind === 'break') audio.play('shatter', { volume: near(tileX(x), tileZ(x)) * 0.8, rate: 0.94 + Math.random() * 0.12 });
      else if (kind === 'proven') { audio.play('chime', { volume: mine ? 0.7 : at * 0.25, rate: 0.9 + Math.random() * 0.25 }); if (mine) feel('tap'); }
      else if (kind === 'fell') { audio.play('sizzle', { volume: mine ? 0.9 : near(x, z) * 0.5 }); if (mine) feel('heavy'); }
      else if (kind === 'burnt') { audio.play('sizzle', { volume: mine ? 1 : near(x, z) * 0.6, rate: 1.25 }); if (mine) { feel('heavy'); setCall({ k: `b${k}`, text: t('arcade.dragon.burnt'), color: colors.danger, hold: 1300 }); } }
      else if (kind === 'push') audio.play('whoosh', { volume: mine ? 0.7 : at * 0.4, rate: 1.15 });
      else if (kind === 'hit') { audio.play('bump', { volume: mine || n === v.me ? 1 : near(x, z) * 0.6 }); if (mine) feel('heavy'); else if (n === v.me) feel('hit'); }
      else if (kind === 'swept') { audio.play('bump', { volume: mine ? 1 : near(x, z) * 0.6, rate: 0.75 }); if (mine) { feel('heavy'); setCall({ k: `w${k}`, text: t('arcade.dragon.swept'), color: colors.danger, hold: 1200 }); } }
      else if (kind === 'drop') { if (mine) { audio.play('good', { rate: 1.2 }); feel('good'); setCall({ k: `d${k}`, text: t('arcade.dragon.dropped', { name: name(n) }), color: colors.warning, hold: 1300 }); } else if (n === v.me) setCall({ k: `d${k}`, text: t('arcade.dragon.droppedYou', { name: name(who) }), color: colors.danger, hold: 1600 }); }
      else if (kind === 'arrive') {
        audio.play(mine ? 'cheer' : 'good', { volume: mine ? 0.9 : 0.35 });
        if (mine) { feel('good'); setCall({ k: `a${k}`, text: t('arcade.dragon.arrived', { n }), line: t('arcade.dragon.arrivedLine'), color: colors.success, hold: 2000 }); }
        else if (n === 1) setCall({ k: `a${k}`, text: t('arcade.dragon.firstThere', { name: name(who) }), color: colors.warning, hold: 1500 });
      } else if (kind === 'renew') { audio.play('chime', { volume: 0.9, rate: 0.6 }); audio.play('good', { volume: 0.4 }); setCall({ k: `n${k}`, text: t('arcade.dragon.renewed'), line: t('arcade.dragon.renewedLine'), color: colors.info, hold: 1500 }); }
      else if (kind === 'roar') audio.play('roar', { volume: 0.85, rate: x === 1 ? 1.18 : 0.95 + Math.random() * 0.1 });
      else if (kind === 'blow') audio.play('fire', { volume: 0.8 });
      else if (kind === 'second') { audio.play('roar', { rate: 1.18 }); audio.play('horn', { volume: 0.6 }); setCall({ k: `s${k}`, text: t('arcade.dragon.second'), line: t('arcade.dragon.secondLine'), color: colors.danger, hold: 2200 }); }
      else if (kind === 'brawl') { audio.play('horn', { volume: 0.7 }); setCall({ k: `r${k}`, text: t('arcade.dragon.brawl'), line: t('arcade.dragon.brawlLine'), color: colors.warning, hold: 2200 }); }
      else if (kind === 'go') { audio.play('horn', { volume: 0.6, rate: 1.1 }); setCall({ k: `g${k}`, text: t('arcade.dragon.go'), color: colors.success, hold: 900 }); }
    }
    if (!o || v.ph !== 'play') return;
    // my own feet
    if (o.m === 2 && !air.current && o.vy > 1) audio.play('jump', { volume: 0.5 });
    air.current = o.m === 2;
    if (v.k < steps.current) steps.current = v.k;
    if (o.m === 1 && o.out === 0 && v.k - steps.current >= 9) { steps.current = v.k; audio.play('footstep', { volume: 0.25, rate: 0.95 + Math.random() * 0.15 }); }
  };
  const live = useRef({ frame, moment, read: controls.read });
  live.current = { frame: trying ? (dt, input) => showing(frame(dt, input), trying) : frame, moment, read: () => coach.see(controls.read()) };

  // the seconds before the start, before the glass comes back and at the end
  const beat = (h: DragonHud): number => (over || h.ph === 'intro' ? 0 : h.left <= 10 ? h.left : h.brawl > 0 && h.brawl <= 5 ? h.brawl : h.renew <= 3 ? h.renew : 0);

  const order = useMemo(() => (over?.score ? ranking(over.score) : null), [over]);
  useEffect(() => {
    if (!order || !over) return;
    audio.play(seat === -1 || order.indexOf(seat) < 3 ? 'win' : 'lose');
    scene.current?.finale(order);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [order]);
  const shown = useRef(order);
  shown.current = order;
  const onReady = useCallback((s: StageScene) => { scene.current = s as DragonScene; if (shown.current) scene.current.finale(shown.current); stage.current?.wake(); }, []);
  const shape = [options.shake, options.glass ?? 'ember', options.dragon ?? 'ruby', options.lava ?? 'fire', options.egg ?? 'gold', motion, rows, crew !== null].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [shake, glass, dragon, lava, egg] = shape.split('|') as [string, string, string, string, string, string];
    return buildDragon(renderer, quality, { shake: shake === 'true', motion, glass, dragon, lava, egg, crew: crew ?? [], mine: seat, rows },
      { frame: (dt, input) => live.current.frame(dt, input), input: () => live.current.read(), moment: (m) => live.current.moment(m) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the crew is fixed once it is known (`shape`)
  }, [shape, motion]);

  const title = over && order ? (over.won === -1 ? t('games.results.draw') : over.won === seat ? t('games.results.youWon') : t('games.results.won', { name: name(over.won) }))
    : !g ? t('arcade.dragon.title') : g.place > 0 ? t('arcade.dragon.inNest', { n: g.place }) : t('arcade.dragon.title');
  const line = over ? t('arcade.arena.finished')
    : !g || !options.hints ? null
    : g.ph === 'intro' ? t('arcade.dragon.hintStart') : seat === -1 ? t('arcade.dragon.watch') : g.place > 0 ? t('arcade.dragon.hintNest') : g.out ? t('arcade.dragon.hintOut') : t('arcade.dragon.hint');

  const desk = useKeyPlaces('dragon', dragonKeys, win, insets, options);
  const buttons = own && !over && hud.status === 'play';
  const bottom = Math.max(insets.bottom, 12) + 6;
  const side = Math.max(insets.left, insets.right, 14);
  const mic = session.id === 'local' ? 0 : MIC;
  const alarm = !over && g?.ph === 'play' ? g.alarm[g.alarm.length - 1] : undefined;
  const warning = alarm === undefined ? undefined : ALARMS[alarm];

  const clock = over || !g ? undefined : <Live store={store} keys={['left']}>{(h) => <ArenaClock hud={{ left: Math.max(1, h.left) }} />}</Live>;
  const chips = g && !over ? (
    <>
      <Live store={store} keys={['renew', 'brawl']}>{(g) => { const low = g.renew <= 3 || g.brawl > 0; return (
      <View style={[styles.chip, low ? { borderColor: colors.warning, backgroundColor: withAlpha(colors.background, 0.92) } : null]} pointerEvents="none" accessible accessibilityLabel={g.brawl > 0 ? t('arcade.dragon.brawlLeft', { count: g.brawl }) : t('arcade.dragon.renewIn', { count: g.renew })}>
        <Icon name={g.brawl > 0 ? 'hourglass' : 'refresh'} size={16} color={low ? colors.warning : colors.textSecondary} />
        <Text variant="captionStrong" style={{ color: low ? colors.warning : colors.text, fontVariant: ['tabular-nums'] }}>{g.brawl > 0 ? t('arcade.dragon.brawlShort', { n: g.brawl }) : t('arcade.dragon.renewShort', { n: g.renew })}</Text>
      </View>
      ); }}</Live>
      <View style={styles.chip} pointerEvents="none" accessible accessibilityLabel={t('arcade.dragon.inNestCount', { count: g.order.length })}>
        <Icon name="trophy" size={15} color={colors.warning} />
        <Text variant="captionStrong" style={{ fontVariant: ['tabular-nums'] }}>{`${g.order.length}/${seats}`}</Text>
      </View>
    </>
  ) : null;

  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (Math.abs(width - screen.width) > 2 || Math.abs(height - screen.height) > 2) setSpace((s) => (s && Math.abs(s.width - width) < 1 && Math.abs(s.height - height) < 1 ? s : { width, height })); else setSpace(null); }}>
      <View style={styles.fill}>
        {crew && read && settled ? <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.dragon.sceneLabel')} onReady={onReady} lively /> : null}
      </View>
      {options.names && !over ? <NameTags tags={tags} places={names.places} w={win.width} h={win.height} /> : null}
      {fitting ? null : <StatusBar hidden={wide} />}
      <View style={styles.top} pointerEvents="box-none">
        {wide ? (
          <View style={[styles.bar, { paddingTop: fitting ? Math.max(insets.top, 6) : 8, paddingHorizontal: side }]} pointerEvents="box-none">
            <View style={styles.end} pointerEvents="box-none"><StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.background, 0.72)} />{chips}</View>
            <View style={styles.middle} pointerEvents="none">
              {clock}
              {over || g?.place || (line && g?.ph === 'intro') ? <View style={styles.word} accessibilityLiveRegion="polite"><Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={[styles.center, options.bigText ? { fontSize: 18, lineHeight: 23 } : null]}>{over || g?.place ? title : line}</Text></View> : null}
            </View>
            <View style={[styles.end, { justifyContent: 'flex-end' }]} pointerEvents="box-none"><DeskButtons size={42} background={withAlpha(colors.background, 0.72)} /><IconButton icon="gear" variant="hud" size={42} label={t('arcade.kit.settings')} onPress={kit.openSettings} /></View>
          </View>
        ) : (
          <>
            <View><MatchTop float title={title} line={over ? line : null} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={clock} /></View>
            {chips ? <View style={styles.strip} pointerEvents="none">{chips}</View> : null}
          </>
        )}
        <View pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
      </View>
      {g && options.ladder && !over ? <Live store={store} keys={['way', 'order', 'ladder']}>{(h) => <Ladder g={h} me={seat} name={name} few={wide || win.height < 700} style={wide ? { left: side + mic, top: 62 } : { left: 10 + mic, top: '19%' }} />}</Live> : null}
      {buttons ? (
        <View style={styles.fill} pointerEvents="box-none">
          <StickSpot desk={desk} fixed={options.stick === 'fixed'} label={t('arcade.dragon.stick')} onChange={controls.stick} />
          <KeySpot at={desk.at.push}><Live store={store} keys={['push']}>{(g) => <HoldButton icon="hand-left" label={t('arcade.dragon.push')} name={t('arcade.dragon.pushName')} size={desk.at.push!} color={colors.surfaceRaised} ink={colors.text} fill={g.push < 1 ? g.push : undefined} dim={g.push < 1} onChange={(d) => controls.press(BTN.push, d)} />}</Live></KeySpot>
          <KeySpot at={desk.at.jump}><HoldButton icon="arrow-up" label={t('arcade.dragon.jump')} name={t('arcade.dragon.jumpName')} size={desk.at.jump!} color={alarm === TAIL ? colors.warning : colors.primary} ink={alarm === TAIL ? colors.background : colors.onPrimary} onChange={(d) => controls.press(BTN.jump, d)} /></KeySpot>
        </View>
      ) : null}
      {aside && !over ? (
        <KeySpot at={desk.at.straighten}><Pressable accessibilityRole="button" accessibilityLabel={t('arcade.dragon.straighten')} onPress={() => { scene.current?.straighten(); audio.play('tap'); }} style={[styles.view, { width: desk.at.straighten!.w, height: desk.at.straighten!.h }]}>
          <Icon name="compass" size={24} color={colors.text} />
        </Pressable></KeySpot>
      ) : null}
      {coach.show(over ? null : line, options.bigText)}
      <PartyWait store={store} hud={hud} count={(h) => (h.ph === 'intro' && h.t <= 3 ? h.t : 0)} other={t('arcade.dragon.others')} motion={motion} />
      <Beat store={store} of={beat} tell={() => audio.play('tick', { volume: 0.7 })} />
      {warning ? (
        <View style={[styles.over, { top: wide ? '25%' : '20%' }]} pointerEvents="none">
          <Pop k={`${alarm}`} still={!motion}>
            <View style={styles.alarm} accessibilityLiveRegion="assertive"><Icon name={warning.icon} size={22} color={colors.background} /><Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.background }}>{t(`arcade.dragon.alarm.${warning.text}`)}</Text></View>
          </Pop>
        </View>
      ) : null}
      {call && !over ? (
        <View style={[styles.over, { top: wide ? '36%' : '28%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]} accessibilityLiveRegion="polite">
              <Text variant="title" style={[styles.center, { color: call.color }]} numberOfLines={2} adjustsFontSizeToFit>{call.text}</Text>
              {call.line ? <Text variant="body" tone="secondary" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {kit.sheet}
    </View>
  );
}

/** Who leads: in the nest by arrival, the others by the way they have come. The first and I are always on it. */
function Ladder({ g, me, name, few, style }: { g: Pick<DragonHud, 'way' | 'order' | 'ladder'>; me: number; name(n: number): string; few: boolean; style: { left: number; top: number | '19%' } }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const most = few ? 4 : 5;
  const top = g.ladder.slice(0, most);
  const list = me === -1 || top.includes(me) ? top : [...top.slice(0, most - 1), me];
  return (
    <View style={[styles.ladder, style]} pointerEvents="none" accessible accessibilityLabel={list.map((s) => `${g.ladder.indexOf(s) + 1}. ${name(s)}`).join(', ')}>
      {list.map((s) => {
        const there = g.order.includes(s);
        return (
          <View key={s} style={[styles.rung, s === me ? { borderColor: colors.primary } : null]}>
            <View style={[styles.number, { backgroundColor: SEAT_COLORS[s % 8] }]}><Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 14, color: colors.background }}>{g.ladder.indexOf(s) + 1}</Text></View>
            {there ? <Icon name="trophy" size={13} color={colors.warning} /> : <View style={styles.track}><View style={{ width: `${(g.way[s] ?? 0) * 5}%`, height: '100%', backgroundColor: SEAT_COLORS[s % 8] }} /></View>}
            <Text variant="captionStrong" numberOfLines={1} style={{ maxWidth: 76, fontSize: 12, lineHeight: 15 }}>{name(s)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function DragonResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  if (!r?.stats.nest) return null;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.dragon.${BOTS[n % 8]!}`); };
  const cols = [['falls', 'colFalls'], ['drops', 'colDrops']] as const;
  return (
    <View style={styles.table}>
      <View style={styles.line}>
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('arcade.dragon.colPlayer')}</Text>
        {cols.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.dragon.${label}`)}</Text>)}
        <Text variant="caption" tone="secondary" style={styles.cell}>{t('arcade.dragon.colPoints')}</Text>
      </View>
      {ranking(r.score).map((s, i) => (
        <View key={s} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${i + 1}. ${name(s)}, ${t('arcade.dragon.colPoints')} ${r.score[s]}, ${cols.map(([k, label]) => `${t(`arcade.dragon.${label}`)} ${r.stats[k]?.[s] ?? 0}`).join(', ')}`}>
          <View style={[styles.dot, { backgroundColor: SEAT_COLORS[s % 8] }]} />
          <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(s)}</Text>
          {(r.stats.nest?.[s] ?? 0) > 0 ? <Icon name="trophy" size={14} color={colors.warning} /> : null}
          {cols.map(([k]) => <Text key={k} variant="body" style={styles.cell}>{r.stats[k]?.[s] ?? 0}</Text>)}
          <Text variant="bodyStrong" style={styles.cell}>{r.score[s]}</Text>
        </View>
      ))}
    </View>
  );
}
