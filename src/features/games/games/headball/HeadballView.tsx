import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, IconButton, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { ArenaClock, ArenaStats, ArenaWait } from '../../kit/arena/ArenaCards';
import type { ArenaView } from '../../kit/arena/referee';
import { HZ } from '../../kit/arena/types';
import { useKeyPlaces } from '../../kit/arena/useKeyPlaces';
import { useArena, type Frame } from '../../kit/arena/useArena';
import { MatchTop } from '../../kit/MatchTop';
import { useTurned } from '../../kit/orientation';
import { Pop } from '../../kit/Pop';
import { Seats } from '../../kit/Seats';
import { useOptionsRead } from '../../kit/useGameOptions';
import { Stage3D, type StageHandle, type StageScene } from '../../kit/stage/Stage3D';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import type { GameViewProps } from '../types';

import { BTN, COUNT, READY, headballSim, type HeadState } from './engine/sim';
import { pitchOf, type PlaceId } from './engine/places';
import { DEFAULT_PAIR, SKILLS, choiceOf, costOf, isPair, type Pair } from './engine/skills';
import { headballKeys, padBottom } from './keys';
import { headballKit } from './kit';
import { HAIR, SHIRT, SKIN } from './skins';
import { RIVAL_SHIRT, type Outfit } from './view/figure';
import { Pad, type PadSkills } from './view/Pad';
import { SoilStrip } from './view/padArt';
import { SkillPick } from './view/SkillPick';
import { EXTRA_COLORS, buildHeadball, type HeadballScene } from './view/scene';
import { WideHud } from './view/WideHud';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { flex: 1, minHeight: 0, marginTop: 6, overflow: 'hidden' as const },
  over: { position: 'absolute' as const, left: 14, right: 14, top: '16%' as const, alignItems: 'center' as const },
  sign: { paddingHorizontal: 26, paddingVertical: 8, borderRadius: 24, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 3 },
  strip: { alignItems: 'center' as const, paddingTop: 14 },
  corner: { position: 'absolute' as const, right: 10, top: 10 },
});

/** What the other phone says about its figure; anything unknown, and a shirt like mine, is replaced. */
function outfitOf(look: string, notShirt?: string): Outfit {
  const [head = '', skin = '', shirt = ''] = look.split(',');
  const s = SHIRT[shirt] ? shirt : RIVAL_SHIRT;
  return { head: head === 'me' || HAIR[head] ? head : 'curly', skin: SKIN[skin] ? skin : 'brown', shirt: s === notShirt ? RIVAL_SHIRT : s };
}

/** The avatars of the two; a computer and who has none get a look of their own. Null = still asking, for four seconds at most. */
function usePeople(a: string | null, b: string | null): readonly [AvatarCreatorConfig, AvatarCreatorConfig] | null {
  const q = [useCreatorAvatarOf(a), useCreatorAvatarOf(b)];
  const [late, setLate] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLate(true), 4000); return () => clearTimeout(id); }, []);
  const fixed = useRef<readonly [AvatarCreatorConfig, AvatarCreatorConfig] | null>(null);
  const waiting = (a !== null && q[0]!.isLoading) || (b !== null && q[1]!.isLoading);
  // the two looks the game gives are faces one tells apart at once
  if (!fixed.current && (!waiting || late)) fixed.current = [q[0]!.data?.config ?? crewCreatorConfig(0), q[1]!.data?.config ?? crewCreatorConfig(5)];
  return fixed.current;
}

/** What is pressed. A very short tap still counts for a few steps, so that no kick is lost between two pictures. */
function useKeys(on: boolean) {
  const ref = useRef({ held: 0, until: new Map<number, number>() });
  const set = useCallback((bit: number, down: boolean) => {
    const k = ref.current;
    if (down) { k.held |= bit; k.until.set(bit, Date.now() + 70); } else k.held &= ~bit;
  }, []);
  const clear = useCallback(() => { ref.current.held = 0; ref.current.until.clear(); }, []);
  const read = useCallback(() => {
    const k = ref.current;
    let v = k.held;
    const now = Date.now();
    for (const [bit, until] of k.until) if (until > now) { if (bit > BTN.right) v |= bit; } else k.until.delete(bit);
    return v;
  }, []);
  // With a keyboard: arrows or WASD, space or up jumps, X or K kicks high, Z or J flat, C or L is the super shot.
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const map: Record<string, number> = { ArrowLeft: BTN.left, KeyA: BTN.left, ArrowRight: BTN.right, KeyD: BTN.right, ArrowUp: BTN.jump, KeyW: BTN.jump, Space: BTN.jump, KeyX: BTN.kick, KeyK: BTN.kick, KeyZ: BTN.low, KeyJ: BTN.low, KeyC: BTN.power, KeyL: BTN.power, KeyV: BTN.second, Semicolon: BTN.second };
    const key = (down: boolean) => (e: KeyboardEvent) => { const b = map[e.code]; if (b === undefined) return; e.preventDefault(); if (!e.repeat) set(b, down); };
    const [d, u] = [key(true), key(false)];
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); };
  }, [on, set]);
  return { set, read, clear };
}

export function HeadballView({ snapshot: given, session, me, playing, act, onLeave, connection, fitting = false }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // The screen as it is laid out (in the store's fitting room only a part of the phone).
  const [box, setBox] = useState({ w: 0, h: 0 });
  const wide = box.w > box.h;
  const inGame = playing && session.players.some((p) => p.id === me);
  const kit = useMatchKit(headballKit, { inline: wide && !fitting });
  const { options, audio, feel, motion, arranging } = kit;
  // The match begins on its side; the picture is built once the phone has turned.
  const read = useOptionsRead('headball');
  const turned = useTurned(!read ? null : options.hold === 'wide' && !fitting);
  const look = `${String(options.head)},${String(options.skin)},${String(options.shirt)}`;
  // alone on this phone a surprise is drawn once for the match; in a room the server draws the same one from the match. Goods of the store are tried in the stadium
  const alone = useRef(`${Date.now()}`);
  const map = useMemo((): PlaceId => (fitting ? 'stadium' : pitchOf({ ...given.room.settings, match: session.id === 'local' ? alone.current : session.id })), [fitting, session.id]); // eslint-disable-line react-hooks/exhaustive-deps -- a match keeps its pitch
  const snapshot = useMemo(() => (session.id === 'local' ? { ...given, room: { ...given.room, settings: { ...given.room.settings, map } } } : given), [given, session.id, map]);
  const { hud, frame } = useArena(headballSim, { snapshot, session, playing, act }, look);
  const seat = (me ? session.players.findIndex((p) => p.id === me) : -1) as -1 | 0 | 1;
  const people = usePeople(session.players[0]?.id ?? null, session.players[1]?.id ?? null);
  const name = (n: number) => (session.players[n]!.id === me ? t('games.results.you') : personName(session.players[n]!));
  // My shirt is always the one I chose; the other one changes if it is the same.
  const mine = seat === -1 ? 0 : seat;
  const outfits: [Outfit, Outfit] = [outfitOf(''), outfitOf('')];
  outfits[mine] = outfitOf(seat === -1 ? (hud.looks[0] || 'me,tan,red') : look);
  outfits[mine === 0 ? 1 : 0] = outfitOf(hud.looks[mine === 0 ? 1 : 0] || 'me,brown,blue', outfits[mine]!.shirt);
  const tint = outfits.map((o) => SHIRT[o.shirt]!);

  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<HeadballScene | null>(null);
  const keys = useKeys(seat !== -1 && hud.status === 'play' && !arranging);
  // Against the computer the match waits while the buttons are being moved.
  const waits = arranging && session.id === 'local';
  useEffect(() => keys.clear(), [arranging, keys.clear]);
  const [call, setCall] = useState<{ k: string; text: string; line?: string; color: string } | null>(null);
  // The two skills: what was chosen last time stands there again, the match itself keeps what it was told before the whistle.
  const chosen = ([options.skillA, options.skillB].map((x) => SKILLS.indexOf(x as (typeof SKILLS)[number]))) as Pair;
  const pair: Readonly<Pair> = isPair(chosen) ? chosen : DEFAULT_PAIR;
  const [ready, setReady] = useState(false);
  const [skills, setSkills] = useState<PadSkills & { pick: number }>({ pair, energy: 0, on: [], pick: 1 });
  const picking = hud.status === 'play' && hud.count > COUNT / HZ && skills.pick > 0 && seat !== -1;
  const say = useRef(0);
  say.current = hud.count > 0 ? choiceOf(pair) + (ready || !picking ? READY : 0) : 0;

  const events = (f: Frame<HeadState>) => {
    if (seat !== -1) {
      const m = f.s.men[seat];
      const next = { pair: m.sk ?? DEFAULT_PAIR, energy: Math.floor(m.energy / 5) * 5, on: [...(m.hot > 0 ? [0] : []), ...(m.on ?? []).map((x) => x[0])], pick: f.s.pick ?? 0 };
      if (JSON.stringify(next) !== JSON.stringify(skills)) setSkills(next);
    }
    for (const [k, kind, a, b, power] of f.events) {
      if (kind === 'kick') { audio.play('kickball', { rate: 0.95 + Math.random() * 0.1 }); feel('tap'); }
      else if (kind === 'head') audio.play('bonk', { volume: Math.min(1, 0.3 + power / 10), rate: 0.9 + Math.random() * 0.2 });
      else if (kind === 'bounce') audio.play('bounce', { volume: Math.min(0.8, power / 11) });
      else if (kind === 'bar') { audio.play('bar', { volume: Math.min(1, 0.4 + power / 12) }); feel('hit'); }
      else if (kind === 'jump') audio.play('jump', { volume: 0.35, rate: 0.95 + Math.random() * 0.1 });
      else if (kind === 'fire') { audio.play('fire'); feel('heavy'); }
      else if (kind === 'knock') audio.play('bump');
      else if (kind === 'go') audio.play('whistle', { volume: 0.6 });
      else if (kind === 'wall') { if (map === 'street') audio.play('bar', { volume: Math.min(0.5, power / 14), rate: 0.55 }); }
      else if (kind === 'wind') setCall({ k: `w${k}`, text: t('arcade.headball.wind'), line: t(a > 0 ? 'arcade.headball.windRight' : 'arcade.headball.windLeft'), color: colors.info });
      else if (kind === 'token') audio.play('tick', { volume: 0.6, rate: 1.4 });
      else if (kind === 'golden') { audio.play('whistle'); setCall({ k: `o${k}`, text: t('arcade.arena.goldenTitle'), line: t('arcade.arena.goldenLine'), color: colors.warning }); }
      else if (kind === 'skill') { audio.play(power > 0 && b === 4 ? 'bounce' : 'power', { volume: 0.7, rate: 1.15 }); feel('hit'); setCall({ k: `s${k}`, text: t(`arcade.headball.skill.${SKILLS[b]!}`), line: name(a), color: tint[a]! }); }
      else if (kind === 'echo' || kind === 'pull') { audio.play('kickball', { rate: 1.2 }); feel('tap'); }
      else if (kind === 'sheet' || kind === 'soft') audio.play('bump', { volume: 0.6, rate: 0.8 });
      else if (kind === 'hop') audio.play('jump', { volume: 0.5, rate: 1.3 });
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
  const who = useRef(people);
  who.current = people;
  const live = useRef({ frame, events, keys: keys.read, waits });
  live.current = { frame, events, keys: keys.read, waits };

  useEffect(() => { if (hud.count > 0) audio.play('tick', { volume: 0.8 }); }, [hud.count, audio]);
  const over = hud.result;
  useEffect(() => {
    if (!over) return;
    const won = over.won === -1 ? seat === -1 : seat === -1 || over.won === seat;
    audio.play(won ? 'win' : 'lose');
    if (over.won !== -1) scene.current?.goal(over.won as 0 | 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once at the end
  }, [over]);

  const shape = [map === 'stadium' ? options.stadium : map, options.goal ?? '', options.trace ?? '', options.camera, options.trail, options.shake, seat, ...outfits.flatMap((o) => [o.head, o.skin, o.shirt]), motion].map(String).join('|');
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const [stadium, goal, trace, camera, trail, shake, own, h0, s0, c0, h1, s1, c1] = shape.split('|') as [string, string, string, string, string, string, string, string, string, string, string, string, string];
    return buildHeadball(renderer, quality, { stadium, goal, trace, camera, people: who.current!, trail: trail === 'true', shake: shake === 'true', own: Number(own) as -1 | 0 | 1, motion, outfits: [{ head: h0, skin: s0, shirt: c0 }, { head: h1, skin: s1, shirt: c1 }] },
      { frame: (dt, input) => live.current.frame(live.current.waits ? 0 : dt, input), events: (f) => live.current.events(f), keys: () => (say.current > 0 ? say.current : live.current.keys()) });
  }, [shape, motion]);

  const title = over ? (over.won === -1 ? t('games.results.draw') : seat !== -1 && over.won === seat ? t('games.results.youWon') : t('games.results.won', { name: name(over.won) })) : t('arcade.headball.title');
  const line = over ? (over.how === 'walkover' ? t('arcade.arena.walkover') : t('arcade.arena.finished')) : options.hints && seat !== -1 ? (skills.pair.some((id) => skills.energy >= costOf(id)) ? t('arcade.headball.ready') : t('arcade.headball.hint')) : null;

  const side = Math.max(insets.left, insets.right, 14);
  const desk = useKeyPlaces('headball', headballKeys, { width: box.w, height: box.h }, insets, options);
  const area = box.w > 0;
  const strip = seat !== -1 && area;
  const press = (bit: number, down: boolean) => { if (down && (bit === BTN.power || bit === BTN.second) && skills.energy >= costOf(skills.pair[bit === BTN.power ? 0 : 1])) feel('heavy'); keys.set(bit, down); };
  const arrange = inGame && !over ? kit.arrange : undefined;
  const clock = over ? undefined : <ArenaClock hud={hud} />;
  const onLayout = (e: LayoutChangeEvent) => { const { width: w, height: h } = e.nativeEvent.layout; setBox((p) => (p.w === w && p.h === h ? p : { w, h })); };
  return (
    <View style={styles.root} onLayout={onLayout}>
      {fitting ? null : <StatusBar hidden={wide} />}
      {wide ? null : <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={clock} />}
      {wide ? null : <Seats me={me} motion={motion} seats={session.players.map((person, i) => ({ person, color: tint[i]!, line: i === seat && hud.ping > 0 ? t('arcade.arena.ping', { n: hud.ping }) : t(i === 0 ? 'arcade.headball.leftGoal' : 'arcade.headball.rightGoal'), score: String(hud.score[i]), active: over?.won === i }))} />}
      <View style={[styles.stage, wide ? { marginTop: 0 } : null]}>
        {read && turned && area && people ? <Stage3D key={shape} ref={stage} build={build} options={options} label={t('arcade.headball.sceneLabel', { a: hud.score[0], b: hud.score[1] })} onReady={(s) => { scene.current = s as HeadballScene; stage.current?.wake(); }} /> : null}
        {wide ? <WideHud names={[name(0), name(1)]} colors={[tint[0]!, tint[1]!]} score={hud.score} side={side} top={fitting ? Math.max(insets.top, 6) : 8} big={options.bigText} clock={clock} title={over ? title : null} line={over ? line : null} onLeave={onLeave} onSettings={kit.openSettings} onArrange={arrange} /> : null}
        <View style={{ position: 'absolute', left: 0, right: 0, top: wide ? 60 : 6 }} pointerEvents="none"><StageNotice error={null} connection={connection} watching={!playing && !over} /></View>
        {arranging || picking ? null : <ArenaWait hud={hud} other={name(seat === 0 ? 1 : 0)} motion={motion} />}
        {!wide && arrange && !arranging ? <View style={styles.corner}><IconButton icon="move-outline" variant="hud" size={40} label={t('arcade.kit.arrange')} onPress={arrange} /></View> : null}
        {call && !arranging ? (
          <View style={styles.over} pointerEvents="none">
            <Pop k={call.k} hold={950} still={!motion}>
              <View style={[styles.sign, { borderColor: call.color }]}>
                <Text variant="display">{call.text}</Text>
                {call.line ? <Text variant="heading">{call.line}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
      </View>
      {strip ? (
        <View style={[styles.strip, { paddingBottom: padBottom(insets.bottom, wide) }]}>
          <SoilStrip />
          <View style={over ? { opacity: 0.45 } : null} pointerEvents={over ? 'none' : 'auto'}>
            <Pad field={desk.ground.field} at={desk.at} labels={options.labels === true} skills={skills} onKey={press} />
          </View>
        </View>
      ) : <View style={{ height: wide ? 0 : insets.bottom, backgroundColor: colors.background }} />}
      {picking && !arranging && area ? (
        <SkillPick
          pair={pair} seconds={hud.count - COUNT / HZ} ready={ready} rival={skills.pick & (seat === 0 ? 4 : 2) ? t('arcade.headball.pick.rival', { name: name(seat === 0 ? 1 : 0) }) : null} box={box} top={insets.top} side={side}
          onPick={(p) => { feel('tap'); audio.play('tap'); kit.set({ skillA: SKILLS[p[0]]!, skillB: SKILLS[p[1]]! }); }} onReady={() => { feel('good'); audio.play('tap'); setReady(true); }}
        />
      ) : null}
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
  return <ArenaStats names={names} colors={[SHIRT.yellow!, SHIRT.stripes!]} rows={[{ label: t('arcade.headball.kicks'), values: pair('kicks') }, { label: t('arcade.headball.headers'), values: pair('headers') }, { label: t('arcade.headball.supers'), values: pair('supers') }, { label: t('arcade.headball.skillsUsed'), values: pair('skills') }]} />;
}
