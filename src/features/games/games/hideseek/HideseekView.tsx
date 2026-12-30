import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StatusBar, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { translateDynamic, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useMyCreatorAvatar } from '@/features/avatar';
import { useTryingSlot } from '@/features/rewards';
import { Icon, Spinner, Text, type IconName } from '@/shared/components';

import { StageClose } from '../../components/StageClose';
import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { DeskButtons } from '../../kit/talk/DeskButtons';
import { ArenaClock, ArenaWait } from '../../kit/arena/ArenaCards';
import { HoldButton } from '../../kit/arena/HoldButton';
import { Joystick } from '../../kit/arena/Joystick';
import type { ArenaView } from '../../kit/arena/referee';
import { useParty } from '../../kit/arena/useParty';
import { MatchTop } from '../../kit/MatchTop';
import { useTurned } from '../../kit/orientation';
import { Pop } from '../../kit/Pop';
import { pressed, pushed, told, type CoachStep } from '../../kit/arena/coach';
import { useCoach } from '../../kit/arena/useCoach';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useOptionsRead } from '../../kit/useGameOptions';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { THINGS } from './engine/school';
import { BTN, hideseekSim } from './engine/sim';
import { hideseekKit } from './kit';
import { SIDE_COLORS, digest, ranking, type HideHud } from './view/hud';
import { buildHideseek, type HideScene, type Moment } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0, gap: 6 },
  sides: { flexDirection: 'row' as const, justifyContent: 'center' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 10 },
  side: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, paddingVertical: 4, paddingHorizontal: 7, borderRadius: 19, borderWidth: 2, backgroundColor: withAlpha(t.colors.background, 0.8) },
  face: { width: 28, height: 28, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2 },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.72) },
  hint: { alignSelf: 'center' as const, maxWidth: '76%' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 16, paddingVertical: 5, borderRadius: 18, backgroundColor: withAlpha(t.colors.background, 0.72) },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 26, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  keys: { alignItems: 'flex-end' as const, gap: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 10 },
  spin: { position: 'absolute' as const, left: 0, right: 0, flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 18 },
  watch: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  watchCard: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, padding: 8, borderRadius: 30, borderWidth: 2, borderColor: SIDE_COLORS[0], backgroundColor: withAlpha(t.colors.background, 0.9) },
  arrow: { width: 48, height: 48, borderRadius: 24, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised },
  blind: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const, gap: 2 },
  edge: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, borderWidth: 7, borderColor: withAlpha(t.colors.danger, 0.7) },
  center: { textAlign: 'center' as const },
  loading: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.background },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 8 },
  cell: { width: 62, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
});

/** What the first match teaches. */
const COACH: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1200 }, { key: 'main', done: pressed(2, BTN.main) }, told('look'), told('sides')];

/** Names of the seats without a person. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'] as const;

/** Stick and buttons. A short tap still counts for a few steps, so that nothing is lost between two pictures. */
function useControls(on: boolean) {
  const ref = useRef({ x: 0, z: 0, held: 0, until: new Map<number, number>(), wasd: new Set<string>() });
  const press = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 140); } else k.held &= ~bit;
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
  // With a keyboard: arrows or WASD, space becomes a thing or touches, E strikes back, Q radar, Z and X turn the thing.
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { Space: BTN.main, KeyE: BTN.strike, KeyQ: BTN.radar, KeyZ: BTN.left, KeyX: BTN.right };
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
  return useMemo(() => ({ press, read, stick: (x: number, z: number) => { ref.current.x = x; ref.current.z = z; } }), [press, read]);
}

/** Who enters as a woman starts as the young woman, who enters as a man as the young man: the avatar says which, before the match begins. */
export function HideseekView(props: GameViewProps) {
  const styles = useStyles(createStyles);
  const avatar = useMyCreatorAvatar();
  // the side and the figure are settled in the first moment of the match: not before this phone's settings were read
  const read = useOptionsRead('hideseek');
  if (avatar.isLoading || !read) return <View style={styles.loading}><Spinner /></View>;
  return <Match {...props} mine={avatar.data?.config?.sex === 'male' ? 'boy' : 'girl'} />;
}

function Match({ snapshot: given, session, me, playing, act, onLeave, connection, fitting = false, mine: sex }: GameViewProps & { mine: 'girl' | 'boy' }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // The screen as it is laid out (in the store's fitting room only a part of the phone).
  const [win, setWin] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => { const { width, height } = e.nativeEvent.layout; setWin((p) => (p.width === width && p.height === height ? p : { width, height })); };
  const wide = win.width > win.height;
  const kit = useMatchKit(hideseekKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // The match is played with the phone on its side; the picture is built once the phone has turned.
  const turned = useTurned(options.hold === 'wide' && !fitting);
  // against the computer one may choose the side; the server has no such rule
  const local = session.id === 'local';
  const [wish] = useState(fitting ? 'hide' : String(options.side));
  const trying = useTryingSlot('hideseek') ?? '';
  const snapshot = useMemo<RoomSnapshot>(() => (local && wish !== 'any' ? { ...given, room: { ...given.room, settings: { ...given.room.settings, wish } } } : given), [given, local, wish]);
  const { hud, frame } = useParty(hideseekSim, { snapshot, session, playing, act }, options.figure === 'girl' || options.figure === 'boy' ? options.figure : sex, digest);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.hideseek.${BOTS[n % 8]!}`); }, [session.players, me, t]);
  const g = hud.game;
  const over = hud.result;
  const mySide = g && seat >= 0 ? g.side[seat]! : -1;
  const hider = mySide === 0;
  const out = !!g && seat >= 0 && g.dead[seat] === 1;
  const controls = useControls(seat !== -1 && hud.status === 'play');

  const coach = useCoach('hideseek', session.id === 'local' && !fitting && ((hud.game?.ph === 'hide' && mySide === 0) || hud.game?.ph === 'seek') && !out && options.hints, COACH, insets.top + 130);
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<HideScene | null>(null);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const steps = useRef(0);
  const beat = useRef(0);
  /** When the next creak, gust or far howl comes. */
  const night = useRef(0);

  const moment = ({ v, fresh, at }: Moment) => {
    const near = (x: number, z: number) => Math.max(0.1, 1 - Math.hypot(x - at[0], z - at[1]) / 13);
    for (const [k, kind, who, x, z, n] of fresh) {
      const mine = who === v.me && who !== -1;
      const by = n === v.me && v.me !== -1;
      if (kind === 'turn') { audio.play('poof', { volume: mine ? 0.9 : near(x, z) * 0.5, rate: 0.95 + Math.random() * 0.12 }); if (mine) feel('pick'); }
      else if (kind === 'found') {
        audio.play('poof', { volume: mine || by ? 1 : near(x, z) * 0.6, rate: 0.8 }); audio.play('gong', { volume: mine || by ? 0.45 : 0.15, rate: 1.4 });
        if (mine) { feel('heavy'); setCall({ k: `f${k}`, text: t('arcade.hideseek.run'), line: t('arcade.hideseek.runLine'), color: colors.danger, hold: 1300 }); }
        else if (by) { feel('good'); setCall({ k: `f${k}`, text: t('arcade.hideseek.foundIt'), line: t('arcade.hideseek.foundItLine'), color: SIDE_COLORS[1], hold: 1200 }); }
      } else if (kind === 'caught') {
        audio.play(mine ? 'lose' : 'seized', { volume: mine || by ? 1 : 0.5 }); feel(mine || by ? 'heavy' : 'tap');
        setCall({ k: `c${k}`, text: mine ? t('arcade.hideseek.youOut') : t('arcade.hideseek.isOut', { name: name(who) }), line: mine ? t('arcade.hideseek.youOutLine') : undefined, color: by ? colors.success : colors.danger, hold: mine ? 1900 : 1300 });
      } else if (kind === 'strike') { audio.play('shock', { volume: mine ? 1 : near(x, z) }); if (mine) feel('good'); }
      else if (kind === 'stun') { audio.play('dazed', { volume: mine ? 1 : near(x, z) * 0.6 }); if (mine) { feel('heavy'); setCall({ k: `s${k}`, text: t('arcade.hideseek.dazed'), color: colors.warning, hold: 1500 }); } }
      else if (kind === 'tap') { audio.play('bump', { volume: mine ? 0.7 : near(x, z) * 0.4, rate: 1.25 }); if (mine) feel('tap'); }
      else if (kind === 'rattle') { audio.play('bump', { volume: mine ? 0.8 : near(x, z), rate: 0.9 }); if (mine) { feel('good'); setCall({ k: `r${k}`, text: t('arcade.hideseek.rattled'), color: SIDE_COLORS[0], hold: 1100 }); } }
      else if (kind === 'swing') audio.play('whoosh', { volume: mine ? 0.5 : near(x, z) * 0.3, rate: 1.2 });
      else if (kind === 'radar') { audio.play('sonar'); feel('pick'); }
      else if (kind === 'hide') { audio.play('schoolbell', { volume: 0.55, rate: 0.9 }); const h = v.me >= 0 && v.side[v.me] === 0; if (v.me >= 0) setCall({ k: `h${k}`, text: t(h ? 'arcade.hideseek.hideNow' : 'arcade.hideseek.count'), line: t(h ? 'arcade.hideseek.hideNowLine' : 'arcade.hideseek.countLine'), color: h ? SIDE_COLORS[0] : SIDE_COLORS[1], hold: 2200 }); }
      else if (kind === 'seek') { audio.play('schoolbell', { volume: 0.7 }); feel('hit'); const h = v.me >= 0 && v.side[v.me] === 0; setCall({ k: `g${k}`, text: t('arcade.hideseek.seekNow'), line: v.me < 0 ? undefined : t(h ? 'arcade.hideseek.seekNowHide' : 'arcade.hideseek.seekNowSeek'), color: SIDE_COLORS[1], hold: 1900 }); }
      else if (kind === 'end') { audio.play('gong'); setCall({ k: `e${k}`, text: t(n === 1 ? 'arcade.hideseek.seekersWin' : 'arcade.hideseek.hidersWin'), line: t(n === 1 ? 'arcade.hideseek.seekersWinLine' : 'arcade.hideseek.hidersWinLine'), color: SIDE_COLORS[n === 1 ? 1 : 0], hold: 3400 }); }
    }
    const own = v.own;
    if (!own || (v.ph !== 'seek' && v.ph !== 'hide')) return;
    if (v.k < beat.current) beat.current = v.k;
    if (v.k < steps.current) steps.current = v.k;
    // the old house makes its own noises
    if (Date.now() > night.current) { if (night.current) { const i = Math.floor(Math.random() * 3); audio.play((['boards', 'gust', 'howl'] as const)[i]!, { volume: i === 2 ? 0.1 : 0.16 + Math.random() * 0.16, rate: 0.85 + Math.random() * 0.3 }); } night.current = Date.now() + 7000 + Math.random() * 11000; }
    // the heart of who hides beats when a seeker comes close
    if (own.side === 0 && v.ph === 'seek') {
      let d = 9;
      v.men.forEach((m, i) => { if (m && v.side[i] === 1) d = Math.min(d, Math.hypot(m.x - own.x, m.z - own.z)); });
      if (d < 3.6 && v.k - beat.current > 14 + d * 4) { beat.current = v.k; audio.play('heart', { volume: 1 - d / 5 }); if (d < 2) feel('tap'); }
    }
    if (own.m === 1 && v.k - steps.current >= (own.form >= 0 ? 13 : 9)) { steps.current = v.k; audio.play('footstep', { volume: own.form >= 0 ? 0.12 : 0.25, rate: 0.95 + Math.random() * 0.15 }); }
  };
  const live = useRef({ frame, moment, read: controls.read });
  live.current = { frame, moment, read: () => coach.see(controls.read()) };

  // Which side I play on this time.
  const half = g?.half ?? 0;
  const meet = g?.ph === 'meet';
  useEffect(() => {
    if (!meet || seat < 0) return;
    setCall({ k: `m${half}`, text: t(hider ? 'arcade.hideseek.youHide' : 'arcade.hideseek.youSeek'), line: t(hider ? 'arcade.hideseek.youHideLine' : 'arcade.hideseek.youSeekLine'), color: SIDE_COLORS[hider ? 0 : 1], hold: 3300 });
    feel('hit');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per half
  }, [half, meet]);
  const last = !over && g && ((g.ph === 'seek' && g.left <= 10) || (g.ph === 'hide' && g.left <= 5)) ? g.left : 0;
  useEffect(() => { if (last > 0) audio.play('tick', { volume: 0.7 }); }, [last, audio]);

  const order = useMemo(() => (over?.score ? ranking(over.score) : null), [over]);
  const winners = useMemo(() => over?.side ?? [], [over]);
  useEffect(() => {
    if (!order) return;
    audio.play(seat === -1 || winners.length === 0 || winners.includes(seat) ? 'win' : 'lose');
    scene.current?.finale(order, winners);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [order]);

  const shown = useRef({ order, winners });
  shown.current = { order, winners };
  const onReady = useCallback((s: StageScene) => { scene.current = s as HideScene; if (shown.current.order) scene.current.finale(shown.current.order, shown.current.winners); stage.current?.wake(); }, []);
  const shape = [options.shake, options.marks, options.puff ?? 'white', options.wave ?? 'sun', options.mark ?? 'side', options.sky ?? 'noon', options.turn, motion, trying].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [shake, marks, puff, wave, mark, sky, turn, , trying] = shape.split('|') as [string, string, string, string, string, string, string, string, string, string];
    return buildHideseek(renderer, quality, { shake: shake === 'true', marks: marks === 'true', puff, wave, mark, sky, turn, motion, trying, alone: local },
      { frame: (dt, input) => live.current.frame(dt, input), input: () => live.current.read(), moment: (m) => live.current.moment(m) });
  }, [shape, motion, local]);

  const own = g?.own ?? null;
  const form = own && own.form >= 0 ? t(`arcade.hideseek.thing.${THINGS[own.form]!.id}` as never) : '';
  const title = over ? (winners.length === 0 ? t('games.results.draw') : t(seat === -1 ? 'arcade.hideseek.over' : winners.includes(seat) ? 'arcade.hideseek.sideWon' : 'arcade.hideseek.sideLost'))
    : !g ? t('arcade.hideseek.title')
    : g.ph === 'hide' ? t(hider ? 'arcade.hideseek.hideTitle' : 'arcade.hideseek.countTitle')
    : g.ph === 'end' || g.ph === 'swap' ? t(g.won === 1 ? 'arcade.hideseek.seekersWin' : 'arcade.hideseek.hidersWin')
    : seat === -1 ? t('arcade.hideseek.title') : t(hider ? 'arcade.hideseek.hiding' : 'arcade.hideseek.seeking');
  const line = over ? t('arcade.arena.finished')
    : !g || !options.hints ? null
    : g.ph === 'swap' ? t('arcade.hideseek.swapLine')
    : g.ph === 'meet' || g.ph === 'end' ? null
    : out ? t('arcade.hideseek.outHint')
    : seat === -1 ? t('arcade.hideseek.watchHint')
    : !own ? null
    : hider ? (own.form >= 0 ? t('arcade.hideseek.asThing', { thing: form }) : own.flee ? t('arcade.hideseek.runLine') : t(own.can ? 'arcade.hideseek.hintCopy' : 'arcade.hideseek.hintNear'))
    : g.ph === 'hide' ? null : t(own.can ? 'arcade.hideseek.hintTouch' : 'arcade.hideseek.hintSeek');

  const big = options.buttons === 'large' ? 1.16 : 1;
  const u = Math.round((wide ? 62 : Math.min(70, win.width * 0.172)) * big);
  const busy = g?.ph === 'seek' || (g?.ph === 'hide' && hider);
  const pads = own && !over && busy;
  const padW = Math.min(win.width * 0.48, 250);
  const padH = Math.round((wide ? Math.min(win.height * 0.62, 230) : 210) * (big > 1 ? 1.08 : 1));
  const bottom = Math.max(insets.bottom, 12) + 6;
  const side = Math.max(insets.left, insets.right, 14);
  const clock = over || !g || g.ph === 'end' || g.ph === 'swap' ? undefined : <ArenaClock hud={{ left: Math.max(1, g.left) }} />;
  /** A button with its waiting time: the seconds stand on it, and it is bright when it can be used. */
  const pad = (icon: IconName, key: 'turn' | 'touch' | 'strike' | 'radar' | 'rattle', bit: number, wait: number, ready: boolean, tone: string, ink: string, size: number, fill?: number) => (
    <HoldButton
      icon={icon} label={wait > 0 ? t('arcade.hideseek.wait', { n: wait }) : t(`arcade.hideseek.${key}`)} name={wait > 0 ? `${t(`arcade.hideseek.${key}Name`)}, ${t('arcade.hideseek.wait', { n: wait })}` : t(`arcade.hideseek.${key}Name`)}
      size={{ w: size, h: size }} color={ready ? tone : colors.surfaceRaised} ink={ready ? ink : colors.text} fill={fill} dim={!ready} onChange={(d) => controls.press(bit, d)}
    />
  );
  const flip = options.swap ? ({ flexDirection: 'row-reverse' } as const) : null;

  return (
    <View style={styles.root} onLayout={onLayout}>
      {fitting ? null : <StatusBar hidden={wide} />}
      <View style={styles.fill}>
        {turned && win.width > 0 ? <Stage3D key={shape} ref={stage} build={build} options={options} label={g ? t('arcade.hideseek.sceneLabel', { count: g.alive }) : t('arcade.hideseek.title')} onReady={onReady} lively /> : null}
      </View>
      {own?.flee && !over ? <View style={styles.edge} pointerEvents="none" /> : null}
      {pads && own ? (
        <View style={[styles.bottom, flip, { paddingHorizontal: side, paddingBottom: bottom }]} pointerEvents="box-none">
          <Joystick size={Math.round(u * 2)} area={{ w: padW, h: padH }} fixed={options.stick === 'fixed'} half={false} label={t('arcade.hideseek.stick')} onChange={controls.stick} />
          <View style={[styles.keys, options.swap ? { alignItems: 'flex-start' } : null]} pointerEvents="box-none">
            <View style={[styles.row, flip]}>
              {g?.ph === 'seek' && own.radar >= 0 && snapshot.room.settings.radar !== 'off' ? pad('radio', 'radar', BTN.radar, own.radar, own.radar === 0, colors.danger, colors.background, u, own.radar > 0 ? own.radarFill : undefined) : null}
            </View>
            <View style={[styles.row, flip]}>
              {hider && g?.ph === 'seek' ? pad('flash', 'strike', BTN.strike, own.strike, own.strike === 0 && own.strikes, colors.warning, colors.background, u) : null}
              {hider
                ? pad('color-wand', 'turn', BTN.main, own.main, own.main === 0 && own.can, SIDE_COLORS[0], colors.background, Math.round(u * 1.28))
                : pad('hand-left', 'touch', BTN.main, 0, own.can && !own.stun, SIDE_COLORS[1], colors.background, Math.round(u * 1.28))}
            </View>
          </View>
        </View>
      ) : null}
      {pads && own && hider && own.form >= 0 ? (
        <View style={[styles.spin, wide ? { bottom: bottom + Math.round(u * 1.28) + 14, justifyContent: options.swap ? 'flex-start' : 'flex-end', paddingHorizontal: side } : { bottom: bottom + padH + 24, justifyContent: 'space-between', paddingHorizontal: side }]} pointerEvents="box-none">
          {(['left', 'right'] as const).map((way) => (
            <HoldButton key={way} icon={way === 'left' ? 'arrow-undo' : 'arrow-redo'} label={t('arcade.hideseek.spin')} name={t(way === 'left' ? 'arcade.hideseek.spinLeft' : 'arcade.hideseek.spinRight')}
              size={{ w: Math.round(u * 0.9), h: Math.round(u * 0.9) }} color={colors.surfaceRaised} ink={colors.text} onChange={(d) => controls.press(BTN[way], d)} />
          ))}
        </View>
      ) : null}
      {g && !over && (out || seat === -1) && (g.ph === 'seek' || g.ph === 'hide') ? (
        <View style={[styles.watch, { bottom: bottom + 8, flexDirection: 'row', justifyContent: 'center', gap: 12 }]} pointerEvents="box-none">
          {out && hider && g.ph === 'seek' ? pad('volume-high', 'rattle', BTN.main, g.prank, g.prank === 0, SIDE_COLORS[0], colors.background, 64) : null}
          <View style={styles.watchCard}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.hideseek.previous')} style={styles.arrow} onPress={() => { scene.current?.next(-1); audio.play('tap'); }}><Icon name="chevron-back" size={24} color={colors.text} /></Pressable>
            <View style={{ alignItems: 'center', paddingHorizontal: 6 }}>
              <Text variant="captionStrong">{t('arcade.hideseek.watching')}</Text>
              <Text variant="caption" tone="secondary">{t('arcade.hideseek.stillIn', { count: g.alive })}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.hideseek.next')} style={styles.arrow} onPress={() => { scene.current?.next(1); audio.play('tap'); }}><Icon name="chevron-forward" size={24} color={colors.text} /></Pressable>
          </View>
        </View>
      ) : null}
      {wide ? (
        <View style={[styles.top, { paddingTop: fitting ? Math.max(insets.top, 6) : 8, paddingHorizontal: side }]} pointerEvents="box-none">
          <View style={styles.bar} pointerEvents="box-none">
            <StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.background, 0.72)} />
            <View style={styles.sides} pointerEvents="none">
              {g ? <Side g={g} me={seat} name={name} side={0} /> : null}
              {clock}
              {g ? <Side g={g} me={seat} name={name} side={1} /> : null}
            </View>
            <View>
              <View style={{ position: 'absolute', right: 52, top: 0 }}><DeskButtons size={46} background={withAlpha(colors.background, 0.72)} /></View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={kit.openSettings} style={({ pressed }) => [styles.round, { opacity: pressed ? 0.75 : 1 }]}><Icon name="gear" size={21} color={colors.text} /></Pressable>
            </View>
          </View>
          {g ? (
            <View style={styles.hint} pointerEvents="none" accessibilityLiveRegion="polite">
              <Text variant="bodyStrong" numberOfLines={1} style={options.bigText ? { fontSize: 19, lineHeight: 25 } : null}>{title}</Text>
              {over && line ? <Text variant="caption" tone="secondary" numberOfLines={1} style={[{ flexShrink: 1 }, options.bigText ? { fontSize: 15, lineHeight: 20 } : null]}>{line}</Text> : null}
            </View>
          ) : null}
          <View pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
        </View>
      ) : (
        <View style={styles.top} pointerEvents="box-none">
          <View><MatchTop float title={title} line={over ? line : null} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={clock} /></View>
          {g ? <View style={styles.sides} pointerEvents="none"><Side g={g} me={seat} name={name} side={0} small={win.width < 360} /><Side g={g} me={seat} name={name} side={1} small={win.width < 360} /></View> : null}
          <View pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
        </View>
      )}
      {coach.show(over ? null : line, options.bigText)}
      <ArenaWait hud={{ status: hud.status, count: 0, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={t('arcade.hideseek.others')} motion={motion} />
      {g?.ph === 'hide' && mySide === 1 && !over ? (
        <View style={[styles.blind, { bottom: wide ? 16 : '14%' }]} pointerEvents="none">
          {g.left <= 5 ? <Text variant="display" style={{ fontSize: wide ? 64 : 112, lineHeight: wide ? 76 : 130, color: SIDE_COLORS[1], fontVariant: ['tabular-nums'] }}>{g.left}</Text> : null}
          <View style={[styles.sign, wide ? { paddingVertical: 6 } : null, { borderColor: SIDE_COLORS[1] }]} accessibilityLiveRegion="polite">
            {g.tour ? <Text variant="bodyStrong" style={styles.center}>{translateDynamic(`arcade.hideseek.tourRoom.${g.tour}`)}</Text> : null}
            <Text variant="caption" style={styles.center}>{t('arcade.hideseek.countLine')}</Text>
          </View>
        </View>
      ) : null}
      {call && !over ? (
        <View style={[styles.over, { top: wide ? '27%' : '20%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]} accessibilityLiveRegion="polite">
              <Text variant="title" style={styles.center} numberOfLines={2} adjustsFontSizeToFit>{call.text}</Text>
              {call.line ? <Text variant="body" tone="secondary" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {kit.sheet}
    </View>
  );
}

/** One side: who of it is still in the game. */
function Side({ g, me, name, side: s, small }: { g: HideHud; me: number; name(n: number): string; side: 0 | 1; /** A narrow phone held upright. */ small?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.side, { borderColor: SIDE_COLORS[s] }, small ? { gap: 2, paddingHorizontal: 5 } : null]}>
      <Icon name={s === 0 ? 'cube' : 'search'} size={16} color={SIDE_COLORS[s]} />
      {g.side.map((q, i) => (q !== s ? null : (
        <View key={i} style={[styles.face, small ? { width: 24, height: 24 } : null, { backgroundColor: g.dead[i] ? colors.surface : SIDE_COLORS[s], borderColor: i === me ? colors.text : 'transparent', opacity: g.dead[i] ? 0.55 : 1 }]} accessible accessibilityLabel={`${name(i)}, ${t(s === 0 ? (g.dead[i] ? 'arcade.hideseek.stateOut' : 'arcade.hideseek.stateHides') : 'arcade.hideseek.stateSeeks')}`}>
          <Icon name={g.dead[i] ? 'close' : g.girl[i] ? 'woman' : 'man'} size={16} color={g.dead[i] ? colors.danger : colors.background} />
        </View>
      )))}
    </View>
  );
}

export function HideseekResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  if (!r?.stats.caught) return null;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.hideseek.${BOTS[n % 8]!}`); };
  const cols = [['caught', 'colCaught'], ['stuns', 'colStuns'], ['life', 'colLife']] as const;
  const show = (k: (typeof cols)[number][0], s: number) => (k === 'life' ? t('arcade.hideseek.wait', { n: r.stats.life?.[s] ?? 0 }) : String(r.stats[k]?.[s] ?? 0));
  return (
    <View style={styles.table}>
      <View style={styles.line}>
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('arcade.hideseek.colPlayer')}</Text>
        {cols.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.hideseek.${label}`)}</Text>)}
        <Text variant="caption" tone="secondary" style={[styles.cell, { width: 50 }]}>{t('arcade.hideseek.colPoints')}</Text>
      </View>
      {ranking(r.score).map((s) => (
        <View key={s} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(s)}, ${t('arcade.hideseek.colPoints')} ${r.score[s]!}, ${cols.map(([k, label]) => `${t(`arcade.hideseek.${label}`)} ${show(k, s)}`).join(', ')}`}>
          <Icon name={r.stats.seeker?.[s] ? 'search' : 'cube'} size={16} color={SIDE_COLORS[r.stats.seeker?.[s] ? 1 : 0]} />
          <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(s)}</Text>
          {cols.map(([k]) => <Text key={k} variant="body" style={styles.cell}>{show(k, s)}</Text>)}
          <Text variant="bodyStrong" style={[styles.cell, { width: 50 }]}>{r.score[s]}</Text>
        </View>
      ))}
    </View>
  );
}
