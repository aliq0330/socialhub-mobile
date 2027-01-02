import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { ArenaClock, ArenaWait } from '../../kit/arena/ArenaCards';
import { HoldButton } from '../../kit/arena/HoldButton';
import { KeySpot, StickSpot } from '../../kit/arena/KeySpot';
import { Beat, Live, LiveHint } from '../../kit/arena/Live';
import { useKeyPlaces } from '../../kit/arena/useKeyPlaces';
import type { ArenaView } from '../../kit/arena/referee';
import { useParty } from '../../kit/arena/useParty';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { pressed, pushed, told, type CoachStep } from '../../kit/arena/coach';
import { useCoach } from '../../kit/arena/useCoach';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useHeld } from '../../kit/orientation';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { BTN, WHO, korebeSim } from './engine/sim';
import { korebeKit } from './kit';
import { korebeKeys } from './keys';
import type { Hour } from './view/hall';
import { digest, ranking, ruledOut, type KorebeHud } from './view/hud';
import { SEAT_COLORS } from './view/people';
import { buildKorebe, type KorebeScene, type Moment } from './view/scene';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0, gap: 6 },
  people: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 5, paddingHorizontal: 10 },
  person: { flex: 1, maxWidth: 76, minWidth: 0, alignItems: 'center' as const, paddingVertical: 4, paddingHorizontal: 2, borderRadius: 14, borderWidth: 2, backgroundColor: withAlpha(t.colors.background, 0.78) },
  slim: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 13, borderWidth: 2, backgroundColor: withAlpha(t.colors.background, 0.78) },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.7) },
  over: { position: 'absolute' as const, left: 14, right: 14, alignItems: 'center' as const },
  sign: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 26, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3 },
  points: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 18, backgroundColor: withAlpha(t.colors.background, 0.85) },
  breath: { height: 12, borderRadius: 6, overflow: 'hidden' as const, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.45), backgroundColor: withAlpha(t.colors.background, 0.6) },
  guess: { position: 'absolute' as const, left: 12, right: 12, alignSelf: 'center' as const, maxWidth: 520, gap: 10, padding: 14, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.96) },
  names: { flexDirection: 'row' as const, gap: 8 },
  name: { flex: 1, minWidth: 0, minHeight: 92, paddingVertical: 10, paddingHorizontal: 4, gap: 4, borderRadius: t.radius.lg, borderWidth: 3, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised },
  clues: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'center' as const, gap: 6 },
  clue: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, backgroundColor: withAlpha(t.colors.warning, 0.2) },
  center: { textAlign: 'center' as const },
  table: { alignSelf: 'stretch' as const, borderRadius: t.radius.xl, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 14, paddingVertical: 6 },
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 8 },
  cell: { width: 66, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
});

/** What the first match teaches. */
const COACH: readonly CoachStep[] = [{ key: 'walk', done: pushed, hold: 1200 }, { key: 'clap', done: pressed(2, BTN.main) }, { key: 'run', done: pressed(2, BTN.run) }, told('blind')];
/** The blindfolded one has a lesson of their own. */
const EBE: readonly CoachStep[] = [{ key: 'rings', done: pushed, hold: 1200 }, { key: 'listen', done: pressed(2, BTN.listen) }, { key: 'catch', done: pressed(2, BTN.main) }];

/** Names of the seats without a person: the names of their colours. */
const BOTS = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7'] as const;

/** Stick and buttons. A short tap still counts for a few steps, so that nothing is lost between two pictures. */
function useControls(on: boolean, toggle: boolean) {
  const ref = useRef({ x: 0, z: 0, held: 0, until: new Map<number, number>(), pick: 0, pickUntil: 0, running: false, wasd: new Set<string>() });
  const [running, setRunning] = useState(false);
  const press = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (bit === BTN.run && toggle) { if (down) { k.running = !k.running; setRunning(k.running); } return; }
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 140); } else k.held &= ~bit;
  }, [toggle]);
  const read = useCallback((): [number, number, number] => {
    const k = ref.current;
    const now = Date.now();
    let b = k.held | (k.running && toggle ? BTN.run : 0);
    for (const [bit, until] of k.until) if (until > now) b |= bit; else k.until.delete(bit);
    if (k.pick && now < k.pickUntil) b |= k.pick << 5;
    let [x, z] = [k.x, k.z];
    if (k.wasd.size) {
      const h = (...c: string[]) => (c.some((v) => k.wasd.has(v)) ? 1 : 0);
      x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'); // i18n-ignore: key codes
      z = h('KeyS', 'ArrowDown') - h('KeyW', 'ArrowUp'); // i18n-ignore: key codes
      const l = Math.hypot(x, z) || 1;
      x /= l; z /= l;
    }
    return [Math.round(x * 100), Math.round(z * 100), b & 127];
  }, [toggle]);
  // With a keyboard: arrows or WASD, Shift runs, C sneaks, space claps or catches, E dashes or listens, 1-3 names somebody.
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { ShiftLeft: BTN.run, ShiftRight: BTN.run, KeyC: BTN.sneak, Space: BTN.main, KeyE: BTN.dash | BTN.listen };
    const move = /^(Arrow|Key[WASD]$)/;
    const key = (down: boolean) => (e: KeyboardEvent) => {
      const k = ref.current;
      if (move.test(e.code)) { e.preventDefault(); if (down) k.wasd.add(e.code); else k.wasd.delete(e.code); return; }
      const n = /^Digit([123])$/.exec(e.code);
      if (n && down) { k.pick = Number(n[1]); k.pickUntil = Date.now() + 400; return; }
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
    press, read, running,
    stick: (x: number, z: number) => { ref.current.x = x; ref.current.z = z; },
    pick: (n: number) => { ref.current.pick = n; ref.current.pickUntil = Date.now() + 400; },
  }), [press, read, running]);
}

/** What the view itself follows; everything else has a part of its own (`kit/arena/Live.tsx`). */
type Own = NonNullable<KorebeHud['own']>;
type Calm = Pick<KorebeHud, 'ph' | 'ebe' | 'score' | 'grab'> & { own: object | null };
const coarse = (h: KorebeHud): unknown => [h.ph, h.ebe, h.score, h.grab, h.own !== null];

export function KorebeView({ snapshot, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const wide = win.width > win.height;
  // on its side the settings are a view over the match, never a window of their own (kit/OverSheet.tsx)
  const kit = useMatchKit(korebeKit, { inline: wide && !fitting });
  const { options, audio, feel, motion } = kit;
  // the match turns the phone on its side; the picture is built once it has turned
  const held = useHeld('korebe', options.hold, fitting);
  const { hud, frame, store, seats } = useParty(korebeSim, { snapshot, session, playing, act }, String(options.figure), digest, coarse);
  const seat = me ? session.players.findIndex((p) => p.id === me) : -1;
  const name = useCallback((n: number): string => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.korebe.${BOTS[n % 7]!}`); }, [session.players, me, t]);
  const g: Calm | null = hud.game;
  const over = hud.result;
  const blind = !!g && seat !== -1 && g.ebe === seat;
  const controls = useControls(seat !== -1 && hud.status === 'play', options.run === 'toggle');

  const coach = useCoach('korebe', session.id === 'local' && !fitting && hud.game?.ph === 'play' && options.hints, blind ? EBE : COACH, insets.top + 130, 10, blind ? '.ebe' : '');
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<KorebeScene | null>(null);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string; hold: number } | null>(null);
  const [plus, setPlus] = useState<{ k: number; n: number } | null>(null);
  const beat = useRef(0);
  const steps = useRef(0);

  const moment = ({ v, fresh, heard }: Moment) => {
    const own = v.own;
    const near = (x: number, z: number) => (own ? Math.max(0.12, 1 - Math.hypot(x - own.x, z - own.z) / 11) : 0.6);
    // under the blindfold only these sounds are left, so they are louder and nothing else is played
    for (const [, kind, x, z] of heard) {
      const volume = Math.min(1, near(x, z) * 1.25);
      if (kind === 'step') audio.play('footstep', { volume: volume * 0.8, rate: 0.9 + Math.random() * 0.2 });
      else if (kind === 'clap') audio.play('handclap', { volume });
      else if (kind === 'giggle') audio.play('giggle', { volume, rate: 0.92 + Math.random() * 0.2 });
      else if (kind === 'sweet') audio.play('lokum', { volume: volume * 0.8 });
      else if (kind === 'dash') audio.play('whoosh', { volume: volume * 0.7 });
      else if (kind === 'touch') { audio.play('bump', { rate: 1.3 }); feel('heavy'); }
    }
    const dark = v.me === v.ebe;
    for (const [k, kind, who, x, z, n] of fresh) {
      const mine = who === v.me && who !== -1;
      if (kind === 'clap' && !dark) audio.play('handclap', { volume: mine ? 0.9 : near(x, z) * 0.7 });
      else if (kind === 'touch' && !dark) { audio.play('bump', { volume: mine ? 1 : 0.5, rate: 1.3 }); if (mine) feel('good'); }
      else if (kind === 'giggle' && !dark) audio.play('giggle', { volume: near(x, z) * 0.8, rate: 0.92 + Math.random() * 0.2 });
      else if (kind === 'sweet' && !dark) { audio.play('lokum', { volume: mine ? 0.9 : near(x, z) * 0.45 }); if (mine) feel('pick'); }
      else if (kind === 'dash' && !dark) audio.play('whoosh', { volume: mine ? 0.8 : near(x, z) * 0.5 });
      else if (kind === 'lunge') { audio.play('whoosh', { volume: near(x, z), rate: 0.85 }); if (mine) feel('hit'); }
      else if (kind === 'miss') audio.play('bump', { volume: near(x, z) * 0.7 });
      else if (kind === 'gong') { audio.play('gong', { volume: 0.7 }); setCall({ k: `n${k}`, text: t('arcade.korebe.gong'), line: t(dark ? 'arcade.korebe.gongBlind' : 'arcade.korebe.gongLine'), color: colors.info, hold: 1500 }); }
      else if (kind === 'go') { audio.play('tick', { rate: 1.3 }); setCall({ k: `g${k}`, text: t('arcade.korebe.go'), line: t(dark ? 'arcade.korebe.goBlind' : 'arcade.korebe.goLine'), color: colors.success, hold: 1300 }); }
      else if (kind === 'pass') setCall({ k: `p${k}`, text: t('arcade.korebe.passed'), color: colors.warning, hold: 1400 });
      else if (kind === 'caught') { audio.play('seized'); feel(mine || dark ? 'heavy' : 'hit'); }
      else if (kind === 'right') { audio.play('cheer', { volume: 0.8 }); if (mine) feel('good'); }
      else if (kind === 'wrong') { audio.play('bad', { volume: 0.8 }); audio.play('giggle', { volume: 0.7 }); if (mine) feel('good'); }
      if (mine && n > 0 && (kind === 'clap' || kind === 'touch' || kind === 'sweet' || kind === 'right' || kind === 'wrong')) setPlus({ k, n });
    }
    if (v.ph !== 'play' || !own) return;
    // my own steps, and the heart when a hand is close
    const e = v.men[v.ebe];
    const close = dark ? v.near.length > 0 : !!e && own.safe === 0 && Math.hypot(e.x - own.x, e.z - own.z) < 1.9;
    if (close && v.k - beat.current > 21) { beat.current = v.k; audio.play('heart', { volume: 0.9 }); if (dark) feel('tap'); }
    if (v.k < beat.current) beat.current = v.k;
    const stride = own.m === 2 ? 8 : own.m === 1 ? 11 : 0;
    if (v.k < steps.current) steps.current = v.k;
    if (stride && v.k - steps.current >= stride) { steps.current = v.k; audio.play('footstep', { volume: own.m === 2 ? 0.3 : 0.17, rate: 0.95 + Math.random() * 0.15 }); }
  };
  const live = useRef({ frame, moment, read: controls.read });
  live.current = { frame, moment, read: () => coach.see(controls.read()) };

  // Who wears the blindfold now.
  const ebe = g?.ebe ?? -1;
  const intro = g?.ph === 'intro';
  useEffect(() => {
    if (ebe < 0 || !intro) return;
    const mine = ebe === seat;
    setCall({ k: `e${ebe}-${Date.now()}`, text: mine ? t('arcade.korebe.youEbe') : t('arcade.korebe.isEbe', { name: name(ebe) }), line: t(mine ? 'arcade.korebe.youEbeLine' : 'arcade.korebe.isEbeLine'), color: SEAT_COLORS[ebe % 7]!, hold: 2300 });
    feel(mine ? 'heavy' : 'tap');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per turn
  }, [ebe, intro]);

  const order = useMemo(() => (over?.score ? ranking(over.score) : null), [over]);
  useEffect(() => {
    if (!order || !over) return;
    const won = seat === -1 || over.won === seat || (over.won === -1 && order[0] !== undefined && over.score[seat] === over.score[order[0]]);
    audio.play(won || order.indexOf(seat) < 3 ? 'win' : 'lose');
    scene.current?.finale(order);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [order]);

  const shown = useRef(order);
  shown.current = order;
  const onReady = useCallback((s: StageScene) => { scene.current = s as KorebeScene; if (shown.current) scene.current.finale(shown.current); stage.current?.wake(); }, []);
  const shape = [options.hour, options.rings, options.blindfold, options.shake, options.band ?? 'red', options.lantern ?? 'amber', motion].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [hour, rings, blindfold, shake, band, lantern] = shape.split('|') as [Hour, string, string, string, string, string, string];
    return buildKorebe(renderer, quality, { hour, rings: rings === 'true', blindfold, shake: shake === 'true', band, lantern, motion },
      { frame: (dt, input) => live.current.frame(dt, input), input: () => live.current.read(), moment: (m) => live.current.moment(m) });
  }, [shape, motion]);

  const grab = g?.grab ?? null;
  const mustGuess = blind && g?.ph === 'guess' && !!grab;
  const title = over && order ? (over.won === -1 ? t('games.results.draw') : over.won === seat ? t('games.results.youWon') : t('games.results.won', { name: name(over.won) }))
    : !g ? t('arcade.korebe.title')
    : g.ph === 'guess' ? (blind ? t('arcade.korebe.who') : t('arcade.korebe.guessing', { name: name(g.ebe) }))
    : g.ph === 'reveal' && grab ? (grab.right ? t('arcade.korebe.rightTitle') : t('arcade.korebe.wrongTitle'))
    : blind ? t('arcade.korebe.youEbe') : t('arcade.korebe.isEbe', { name: name(g.ebe) });
  const line = (g: KorebeHud): string | null => over || !options.hints ? null
    : g.ph === 'reveal' && grab && grab.seat >= 0 ? (grab.seat === seat ? t(grab.right ? 'arcade.korebe.rightYou' : 'arcade.korebe.wrongYou') : t(grab.right ? 'arcade.korebe.rightLine' : 'arcade.korebe.wrongLine', { name: name(grab.seat) }))
    : g.ph === 'guess' ? (grab && grab.seat >= 0 ? (grab.seat === seat ? t('arcade.korebe.heldYou') : t('arcade.korebe.heldLine', { name: name(grab.seat) })) : null)
    : seat === -1 ? t('arcade.korebe.watch')
    : blind ? t('arcade.korebe.hintBlind') : g.own?.safe ? t('arcade.korebe.hintSafe') : g.own?.close ? t('arcade.korebe.hintTouch') : t('arcade.korebe.hint');

  const desk = useKeyPlaces('korebe', korebeKeys, win, insets, options);
  const u = desk.ground.u;
  const buttons = seat !== -1 && !over && !!g?.own && !mustGuess && g?.ph !== 'reveal';
  const bottom = Math.max(insets.bottom, 12) + 6;
  const running = options.run === 'toggle' && controls.running;
  const breath = (own: Own) => (
    <View style={[styles.breath, { width: desk.at.breath!.w, height: desk.at.breath!.h }]} accessible accessibilityRole="progressbar" accessibilityLabel={t('arcade.korebe.breath')} accessibilityValue={{ min: 0, max: 100, now: Math.round(own.breath * 100) }}>
      <View style={{ width: `${Math.round(own.breath * 100)}%`, height: '100%', backgroundColor: own.puff ? colors.danger : own.breath < 0.3 ? colors.warning : colors.success }} />
    </View>
  );
  const pads = (own: Own) => (
    <>
      <KeySpot at={desk.at.breath}>{breath(own)}</KeySpot>
      <KeySpot at={desk.at.dash}>
        {blind
          ? <HoldButton icon="ear" label={t('arcade.korebe.listen')} name={t('arcade.korebe.listenName')} size={desk.at.dash!} color={own.listening ? colors.info : colors.surfaceRaised} ink={own.listening ? colors.background : colors.text} fill={own.listen < 1 ? own.listen : undefined} dim={own.listen < 1} onChange={(d) => controls.press(BTN.listen, d)} />
          : <HoldButton icon="flash" label={t('arcade.korebe.dash')} name={t('arcade.korebe.dashName')} size={desk.at.dash!} color={colors.surfaceRaised} ink={colors.text} fill={own.dash < 1 ? own.dash : undefined} dim={own.dash < 1} onChange={(d) => controls.press(BTN.dash, d)} />}
      </KeySpot>
      <KeySpot at={desk.at.main}><HoldButton icon={blind ? 'hand-left' : own.close ? 'hand-left' : 'megaphone'} label={t(blind ? 'arcade.korebe.catch' : own.close ? 'arcade.korebe.touch' : 'arcade.korebe.clap')} name={t(blind ? 'arcade.korebe.catchName' : own.close ? 'arcade.korebe.touchName' : 'arcade.korebe.clapName')} size={desk.at.main!} color={own.close ? colors.warning : colors.primary} ink={own.close ? colors.background : colors.onPrimary} fill={own.main < 1 && !own.close ? own.main : undefined} dim={own.main < 1 && !own.close} onChange={(d) => controls.press(BTN.main, d)} /></KeySpot>
      <KeySpot at={desk.at.run}><HoldButton icon="walk" label={t(running ? 'arcade.korebe.running' : 'arcade.korebe.run')} name={t('arcade.korebe.runName')} size={desk.at.run!} color={own.puff ? colors.surface : running ? colors.success : colors.info} ink={own.puff ? colors.text : colors.background} dim={own.puff} onChange={(d) => controls.press(BTN.run, d)} /></KeySpot>
    </>
  );

  return (
    <View style={styles.root}>
      <View style={styles.fill}>
        {held ? <Stage3D key={shape} ref={stage} build={build} options={options} label={g ? t('arcade.korebe.sceneLabel', { name: name(g.ebe) }) : t('arcade.korebe.title')} onReady={onReady} lively /> : null}
      </View>
      {fitting ? null : <StatusBar hidden={wide} />}
      {buttons ? (
        <View style={styles.fill} pointerEvents="box-none">
          <StickSpot desk={desk} fixed={options.stick === 'fixed'} half={!blind} label={t('arcade.korebe.stick')} onChange={controls.stick} />
          <Live store={store} keys={['own']}>{(h) => (h.own ? pads(h.own) : null)}</Live>
        </View>
      ) : null}
      <View style={[styles.top, wide ? { paddingHorizontal: Math.max(insets.left, insets.right) } : null]} pointerEvents="box-none">
        <View><MatchTop float title={title} line={over ? t('arcade.arena.finished') : null} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over || !g ? undefined : <Live store={store} keys={['left']}>{(h) => <ArenaClock hud={{ left: Math.max(1, h.left) }} />}</Live>} /></View>
        {g ? <View style={wide ? { marginTop: -52 } : null} pointerEvents="none"><People g={g} seats={seats} me={seat} name={name} slim={wide} /></View> : null}
        <View pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
      </View>
      <LiveHint store={store} text={line} show={coach.show} big={options.bigText} />
      <Beat store={store} of={(h) => (!over && h.left <= 10 && h.ph !== 'intro' ? h.left : 0)} tell={() => audio.play('tick', { volume: 0.7 })} />
      <ArenaWait hud={{ status: hud.status, count: 0, error: hud.error, waitUntil: hud.waitUntil, tries: hud.tries }} other={t('arcade.korebe.others')} motion={motion} />
      {call && !mustGuess && !over ? (
        <View style={[styles.over, { top: wide ? '26%' : '18.5%' }]} pointerEvents="none">
          <Pop k={call.k} hold={call.hold} still={!motion}>
            <View style={[styles.sign, { borderColor: call.color }]} accessibilityLiveRegion="polite">
              <Text variant="title" style={styles.center} numberOfLines={2} adjustsFontSizeToFit>{call.text}</Text>
              {call.line ? <Text variant="body" tone="secondary" style={styles.center}>{call.line}</Text> : null}
            </View>
          </Pop>
        </View>
      ) : null}
      {plus && !over ? (
        <View style={[styles.over, { top: wide ? '46%' : '52%' }]} pointerEvents="none">
          <Pop k={plus.k} hold={700} still={!motion}><View style={styles.points}><Text variant="title" style={{ color: colors.warning }}>{t('arcade.korebe.plus', { n: plus.n })}</Text></View></Pop>
        </View>
      ) : null}
      {mustGuess && grab ? <Live store={store} keys={['t', 'who']}>{(h) => <Guess g={h} grab={grab} name={name} bottom={bottom} wide={wide} onPick={(n) => { controls.pick(n); feel('pick'); audio.play('tap'); }} />}</Live> : null}
      {kit.sheet}
    </View>
  );
}

/** Up to seven share the width of a phone: the strip says first names, the full one stands in the points and for a screen reader. */
const firstName = (name: string): string => name.trim().split(/\s+/)[0] || name;

/** Everybody's colour and points; the band marks who cannot see. */
function People({ g, seats, me, name, slim }: { g: Calm; seats: number; me: number; name(n: number): string; slim: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.people} pointerEvents="none">
      {Array.from({ length: seats }, (_, i) => {
        const ebe = i === g.ebe;
        return (
          <View key={i} style={[slim ? styles.slim : styles.person, { borderColor: ebe ? colors.primary : i === me ? colors.text : 'transparent' }]} accessible accessibilityLabel={`${name(i)}, ${t('arcade.korebe.pointsOf', { count: g.score[i] ?? 0 })}${ebe ? `, ${t('arcade.korebe.ebe')}` : ''}`}>
            <View style={[styles.dot, { backgroundColor: SEAT_COLORS[i % 7] }]}>{ebe ? <Icon name="eye-off" size={13} color={colors.text} /> : null}</View>
            <Text variant="captionStrong" style={{ fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums'] }}>{g.score[i] ?? 0}</Text>
            {slim ? null : <Text variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 10, lineHeight: 13 }}>{firstName(name(i))}</Text>}
          </View>
        );
      })}
    </View>
  );
}

/** Three names and what the hands can feel. */
function Guess({ g, grab, name, bottom, wide, onPick }: { g: Pick<KorebeHud, 't' | 'who'>; grab: NonNullable<KorebeHud['grab']>; name(n: number): string; bottom: number; wide: boolean; onPick(n: number): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const clues = [
    grab.girl === null ? null : t(grab.girl ? 'arcade.korebe.clueGirl' : 'arcade.korebe.clueBoy'),
    grab.tall === null ? null : t(grab.tall ? 'arcade.korebe.clueTall' : 'arcade.korebe.clueShort'),
    grab.not < 0 ? null : t('arcade.korebe.clueNot', { name: name(grab.not) }),
  ].filter((x): x is string => x !== null);
  return (
    <View style={[styles.guess, { bottom }, wide && { maxWidth: 420 }]}>
      <Text variant="heading" style={styles.center}>{t('arcade.korebe.whoLine', { n: g.t })}</Text>
      <View style={styles.names}>
        {grab.options.map((s, i) => {
          const out = ruledOut(s, grab, g.who);
          const bits = g.who[s] ?? 0;
          return (
            <Pressable key={s} accessibilityRole="button" accessibilityLabel={name(s)} accessibilityState={{ disabled: false, selected: grab.pick === s }} onPress={() => onPick(i + 1)} style={({ pressed }) => [styles.name, { borderColor: SEAT_COLORS[s % 7], opacity: out ? 0.4 : pressed ? 0.75 : 1 }]}>
              <View style={[styles.dot, { width: 28, height: 28, borderRadius: 14, backgroundColor: SEAT_COLORS[s % 7] }]}><Icon name={bits & WHO.girl ? 'woman' : 'man'} size={17} color={colors.text} /></View>
              <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{name(s)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>{t(bits & WHO.tall ? 'arcade.korebe.tall' : 'arcade.korebe.short')}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.clues} accessibilityLiveRegion="polite">
        {clues.length === 0 ? <Text variant="caption" tone="secondary">{t('arcade.korebe.feeling')}</Text> : clues.map((c) => <View key={c} style={styles.clue}><Text variant="captionStrong">{c}</Text></View>)}
      </View>
    </View>
  );
}

export function KorebeResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const session = snapshot.session;
  const v = session?.view as ArenaView | null | undefined;
  if (!session || !v?.how) return null;
  if (v.how === 'lost') return <Text variant="body" tone="secondary" style={styles.center}>{t('arcade.arena.lost')}</Text>;
  const r = v.result;
  if (!r?.stats.caught) return null;
  const name = (n: number) => { const p = session.players[n]; return p ? (p.id === me ? t('games.results.you') : personName(p)) : t(`arcade.korebe.${BOTS[n % 7]!}`); };
  const cols = [['caught', 'colCaught'], ['touches', 'colTouches']] as const;
  return (
    <View style={styles.table}>
      <View style={styles.line}>
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('arcade.korebe.colPlayer')}</Text>
        {cols.map(([k, label]) => <Text key={k} variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit style={styles.cell}>{t(`arcade.korebe.${label}`)}</Text>)}
        <Text variant="caption" tone="secondary" style={styles.cell}>{t('arcade.korebe.colPoints')}</Text>
      </View>
      {ranking(r.score).map((s) => (
        <View key={s} style={[styles.line, { borderTopWidth: 1, borderTopColor: colors.border }]} accessible accessibilityLabel={`${name(s)}, ${t('arcade.korebe.pointsOf', { count: r.score[s]! })}, ${cols.map(([k, label]) => `${t(`arcade.korebe.${label}`)} ${r.stats[k]?.[s] ?? 0}`).join(', ')}`}>
          <View style={[styles.dot, { width: 14, height: 14, backgroundColor: SEAT_COLORS[s % 7] }]} />
          <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(s)}</Text>
          {cols.map(([k]) => <Text key={k} variant="body" style={styles.cell}>{r.stats[k]?.[s] ?? 0}</Text>)}
          <Text variant="bodyStrong" style={styles.cell}>{r.score[s]}</Text>
        </View>
      ))}
    </View>
  );
}
