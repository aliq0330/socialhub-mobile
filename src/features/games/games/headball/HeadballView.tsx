import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { ArenaClock, ArenaStats, ArenaWait } from '../../kit/arena/ArenaCards';
import { HoldButton, SteerButtons } from '../../kit/arena/HoldButton';
import type { ArenaView } from '../../kit/arena/referee';
import { useArena, type Frame } from '../../kit/arena/useArena';
import { MatchTop } from '../../kit/MatchTop';
import { useTurned } from '../../kit/orientation';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { BTN, FULL, headballSim, type HeadState } from './engine/sim';
import { headballKit } from './kit';
import { RIVAL_SHIRT, SHIRT, SKIN, type Outfit } from './view/figure';
import { EXTRA_COLORS, buildHeadball, type HeadballScene } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0, marginTop: 6, overflow: 'hidden' as const },
  over: { position: 'absolute' as const, left: 14, right: 14, top: '16%' as const, alignItems: 'center' as const },
  sign: { paddingHorizontal: 26, paddingVertical: 8, borderRadius: 24, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3 },
  pad: { paddingHorizontal: 14, paddingTop: 10, gap: 8, backgroundColor: t.colors.surfaceSecondary, borderTopWidth: 2, borderTopColor: t.colors.border },
  row: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  hands: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 10 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: t.colors.text },
  who: { maxWidth: 120 },
  mini: { alignSelf: 'center' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 16, paddingVertical: 2, borderRadius: 16, backgroundColor: withAlpha(t.colors.background, 0.85) },
});

const HEADS = ['short', 'mohawk', 'curly', 'beard', 'cap', 'ponytail'];
/** What the other phone says about its figure; anything unknown, and a shirt like mine, is replaced. */
function outfitOf(look: string, notShirt?: string): Outfit {
  const [head = '', skin = '', shirt = ''] = look.split(',');
  const s = SHIRT[shirt] ? shirt : RIVAL_SHIRT;
  return { head: HEADS.includes(head) ? head : 'curly', skin: SKIN[skin] ? skin : 'brown', shirt: s === notShirt ? RIVAL_SHIRT : s };
}

/** What is pressed. A very short tap still counts for a few steps, so that no kick is lost between two pictures. */
function useKeys(on: boolean) {
  const ref = useRef({ held: 0, until: new Map<number, number>() });
  const set = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 70); } else k.held &= ~bit;
  }, []);
  const read = useCallback(() => {
    const k = ref.current;
    let v = k.held;
    const now = Date.now();
    for (const [bit, until] of k.until) if (until > now) { if (bit > BTN.right) v |= bit; } else k.until.delete(bit);
    return v;
  }, []);
  // With a keyboard: arrows or WASD, space or up jumps, X or K kicks, C or L is the super shot.
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { ArrowLeft: BTN.left, KeyA: BTN.left, ArrowRight: BTN.right, KeyD: BTN.right, ArrowUp: BTN.jump, KeyW: BTN.jump, Space: BTN.jump, KeyX: BTN.kick, KeyK: BTN.kick, KeyC: BTN.power, KeyL: BTN.power };
    const key = (down: boolean) => (e: KeyboardEvent) => { const b = map[e.code]; if (b === undefined) return; e.preventDefault(); if (!e.repeat) set(b, down); };
    const [d, u] = [key(true), key(false)];
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); };
  }, [on, set]);
  return { set, read };
}

export function HeadballView({ snapshot, session, me, playing, act, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const wide = win.width > win.height;
  const kit = useMatchKit(headballKit);
  const { options, audio, feel, motion } = kit;
  useTurned(options.screen === 'wide');
  const look = `${String(options.head)},${String(options.skin)},${String(options.shirt)}`;
  const { hud, frame } = useArena(headballSim, { snapshot, session, playing, act }, look);
  const seat = (me ? session.players.findIndex((p) => p.id === me) : -1) as -1 | 0 | 1;
  const name = (n: number) => (session.players[n]!.id === me ? t('games.results.you') : personName(session.players[n]!));
  // My shirt is always the one I chose; the other one changes if it is the same.
  const mine = seat === -1 ? 0 : seat;
  const outfits: [Outfit, Outfit] = [outfitOf(''), outfitOf('')];
  outfits[mine] = outfitOf(seat === -1 ? (hud.looks[0] || 'short,tan,red') : look);
  outfits[mine === 0 ? 1 : 0] = outfitOf(hud.looks[mine === 0 ? 1 : 0] ?? '', outfits[mine]!.shirt);
  const tint = outfits.map((o) => SHIRT[o.shirt]!);

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<HeadballScene | null>(null);
  const keys = useKeys(seat !== -1 && hud.status === 'play');
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string } | null>(null);
  const [energy, setEnergy] = useState(0);

  const events = (f: Frame<HeadState>) => {
    if (seat !== -1) { const m = f.s.men[seat]; const e = m.hot > 0 ? 101 : Math.floor(m.energy / 5) * 5; if (e !== energy) setEnergy(e); }
    for (const [k, kind, a, , power] of f.events) {
      if (kind === 'kick') { audio.play('kickball', { rate: 0.95 + Math.random() * 0.1 }); feel('tap'); }
      else if (kind === 'head') audio.play('bonk', { volume: Math.min(1, 0.3 + power / 10), rate: 0.9 + Math.random() * 0.2 });
      else if (kind === 'bounce') audio.play('bounce', { volume: Math.min(0.8, power / 11) });
      else if (kind === 'bar') { audio.play('bar', { volume: Math.min(1, 0.4 + power / 12) }); feel('hit'); }
      else if (kind === 'jump') audio.play('jump', { volume: 0.35, rate: 0.95 + Math.random() * 0.1 });
      else if (kind === 'fire') { audio.play('fire'); feel('heavy'); }
      else if (kind === 'knock') audio.play('bump');
      else if (kind === 'go') audio.play('whistle', { volume: 0.6 });
      else if (kind === 'token') audio.play('tick', { volume: 0.6, rate: 1.4 });
      else if (kind === 'golden') { audio.play('whistle'); setCall({ k: `o${k}`, text: t('arcade.arena.goldenTitle'), line: t('arcade.arena.goldenLine'), color: colors.warning }); }
      else if (kind === 'power') { audio.play('power'); setCall({ k: `p${k}`, text: t('arcade.headball.super'), line: name(a), color: tint[a]! }); }
      else if (kind === 'goal') {
        const own = seat === -1 || a === seat;
        setCall({ k: `g${k}`, text: power > 1 ? t('arcade.headball.fireGoal') : t('arcade.headball.goal'), line: `${f.sure.score[0]} : ${f.sure.score[1]}`, color: tint[a]! });
        audio.play(own ? 'roar' : 'cheer', { volume: own ? 1 : 0.5 });
        audio.play('whistle', { volume: 0.5 });
        feel(own ? 'good' : 'bad');
        scene.current?.goal(a as 0 | 1);
      } else if (kind[0] === 'x') {
        const i = Number(kind[1]) as 1 | 2 | 3 | 4;
        audio.play(i === 1 ? 'ice' : 'power');
        setCall({ k: `x${k}`, text: t(`arcade.headball.extra${i}`), line: name(a), color: EXTRA_COLORS[i - 1]! });
      }
    }
  };
  const live = useRef({ frame, events, keys: keys.read });
  live.current = { frame, events, keys: keys.read };

  useEffect(() => { if (hud.count > 0) audio.play('tick', { volume: 0.8 }); }, [hud.count, audio]);
  const over = hud.result;
  useEffect(() => {
    if (!over) return;
    const won = over.won === -1 ? seat === -1 : seat === -1 || over.won === seat;
    audio.play(won ? 'win' : 'lose');
    if (over.won !== -1) scene.current?.goal(over.won as 0 | 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [over]);

  const shape = [options.stadium, options.camera, options.trail, options.shake, seat, ...outfits.flatMap((o) => [o.head, o.skin, o.shirt]), motion, options.quality === 'low'].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [stadium, camera, trail, shake, own, h0, s0, c0, h1, s1, c1] = shape.split('|') as [string, string, string, string, string, string, string, string, string, string, string];
    return buildHeadball(renderer, quality, { stadium, camera, trail: trail === 'true', shake: shake === 'true', own: Number(own) as -1 | 0 | 1, motion, outfits: [{ head: h0, skin: s0, shirt: c0 }, { head: h1, skin: s1, shirt: c1 }] },
      { frame: (dt, input) => live.current.frame(dt, input), events: (f) => live.current.events(f), keys: () => live.current.keys() });
  }, [shape, motion]);

  const title = over ? (over.won === -1 ? t('games.results.draw') : seat !== -1 && over.won === seat ? t('games.results.youWon') : t('games.results.won', { name: name(over.won) })) : t('arcade.headball.title');
  const line = over ? (over.how === 'walkover' ? t('arcade.arena.walkover') : t('arcade.arena.finished')) : options.hints && seat !== -1 ? (energy >= FULL ? t('arcade.headball.ready') : t('arcade.headball.hint')) : null;

  const big = options.buttons === 'large' ? 1.16 : 1;
  const short = Math.min(win.width, 430);
  const u = Math.round((wide ? 66 : Math.min(76, short * 0.19)) * big);
  const steer = <SteerButtons names={t('arcade.headball.steer')} size={{ w: u, h: Math.round(u * 1.05) }} onChange={(d) => { keys.set(BTN.left, d === -1); keys.set(BTN.right, d === 1); }} />;
  const ready = energy >= FULL;
  const superShot = (w: number) => <HoldButton icon="flame" label={energy > FULL ? t('arcade.headball.loaded') : t('arcade.headball.super')} name={t('arcade.headball.super')} size={{ w, h: 50 }} color={ready ? colors.warning : colors.surface} ink={ready ? colors.background : colors.text} fill={ready ? undefined : energy / FULL} dim={!ready} onChange={(d) => { keys.set(BTN.power, d); if (d && ready) feel('heavy'); }} />;
  const hands = (
    <View style={[styles.hands, options.swap ? { flexDirection: 'row-reverse' } : null]}>
      <HoldButton icon="arrow-up" label={t('arcade.headball.jump')} name={t('arcade.headball.jump')} size={{ w: u, h: Math.round(u * 1.05) }} color={colors.info} ink={colors.background} onChange={(d) => keys.set(BTN.jump, d)} />
      <HoldButton icon="football" label={t('arcade.headball.kick')} name={t('arcade.headball.kick')} size={{ w: Math.round(u * 1.12), h: Math.round(u * 1.2) }} onChange={(d) => keys.set(BTN.kick, d)} />
    </View>
  );
  const buttons = seat !== -1 && !over;
  const top = <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? undefined : <ArenaClock hud={hud} />} />;
  const flow = options.swap ? { flexDirection: 'row-reverse' as const } : null;
  return (
    <View style={styles.root}>
      {wide ? null : top}
      {wide ? null : <Seats me={me} motion={motion} seats={session.players.map((person, i) => ({ person, color: tint[i]!, line: i === seat && hud.ping > 0 ? t('arcade.arena.ping', { n: hud.ping }) : t(i === 0 ? 'arcade.headball.leftGoal' : 'arcade.headball.rightGoal'), score: String(hud.score[i]), active: over?.won === i }))} />}
      <View style={[styles.stage, wide ? { marginTop: 0 } : null]}>
        <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.headball.sceneLabel', { a: hud.score[0], b: hud.score[1] })} onReady={(s) => { scene.current = s as HeadballScene; stage.current?.wake(); }} />
        {wide ? (
          <View style={[styles.top, { paddingHorizontal: Math.max(insets.left, insets.right) }]} pointerEvents="box-none">
            {top}
            <View style={styles.mini} accessible accessibilityLabel={`${name(0)} ${hud.score[0]}, ${name(1)} ${hud.score[1]}`}>
              <View style={[styles.dot, { backgroundColor: tint[0] }]} /><Text variant="bodyStrong" numberOfLines={1} style={styles.who}>{name(0)}</Text>
              <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>{`${hud.score[0]} : ${hud.score[1]}`}</Text>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.who}>{name(1)}</Text><View style={[styles.dot, { backgroundColor: tint[1] }]} />
            </View>
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: 0, right: 0, top: wide ? 110 : 6 }} pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
        <ArenaWait hud={hud} other={name(seat === 0 ? 1 : 0)} motion={motion} />
        {call ? (
          <View style={styles.over} pointerEvents="none">
            <Pop k={call.k} hold={950} still={!motion}>
              <View style={[styles.sign, { borderColor: call.color }]}>
                <Text variant="display">{call.text}</Text>
                {call.line ? <Text variant="heading">{call.line}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
        {wide && buttons ? (
          <View style={[styles.bottom, styles.row, flow, { paddingHorizontal: Math.max(insets.left, insets.right, 16) + 6, paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
            {steer}
            <View style={{ alignItems: options.swap ? 'flex-start' : 'flex-end', gap: 8 }}>{superShot(150)}{hands}</View>
          </View>
        ) : null}
      </View>
      {!wide && buttons ? (
        <View style={[styles.pad, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
          {superShot(Math.min(win.width, 520) - 28)}
          <View style={[styles.row, flow]}>{steer}{hands}</View>
        </View>
      ) : <View style={{ height: wide ? 0 : insets.bottom, backgroundColor: colors.background }} />}
      {kit.sheet}
    </View>
  );
}

export function HeadballResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.arena.lost')}</Text>;
  const st = v.result?.stats;
  if (!st?.kicks) return null;
  const names = session.players.map((p) => (p.id === me ? t('games.results.you') : personName(p))) as [string, string];
  const pair = (k: string): [string, string] => { const [a, b] = st[k] ?? [0, 0]; return [String(a), String(b)]; };
  return <ArenaStats names={names} colors={[SHIRT.yellow!, SHIRT.stripes!]} rows={[{ label: t('arcade.headball.kicks'), values: pair('kicks') }, { label: t('arcade.headball.headers'), values: pair('headers') }, { label: t('arcade.headball.supers'), values: pair('supers') }]} />;
}
