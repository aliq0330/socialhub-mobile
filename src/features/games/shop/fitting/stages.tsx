import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type * as THREE from 'three';

import { useCurrentUserId } from '@/features/account/public';
import { useT } from '@/core/i18n';
import { OkeyDisplay } from '@/features/okey';
import { useWorn } from '@/features/rewards';
import { REWARD_ITEMS } from '@/features/rewards/public';
import { Button, EmptyState } from '@/shared/components';

import { ResultStage } from '../../components/ResultSummary';
import { GAME_MANIFESTS, defaultSettings } from '../../engine/catalog';
import type { GameAction, Person } from '../../engine/types';
import { CrossArt } from '../../games/nightfall/components/CrossArt';
import { buildWeaponStand } from '../../games/nightfall/render/stand';
import { CROSSHAIRS } from '../../games/nightfall/skins';
import { DEFAULT_VEHICLE_ID } from '../../games/racing/engine/vehicles';
import { buildCarStand } from '../../games/racing/rendering/stand';
import { gameRegistry } from '../../games/registry';
import { RaceStage } from '../../games/subway/components/RaceStage';
import { useRideChoice } from '../../games/subway/store';
import { Stage3D } from '../../kit/stage/Stage3D';
import { pickBots } from '../../solo/bots';
import { useLocalMatch, type LocalSetup } from '../../solo/useLocalMatch';
import { SAMPLES, sampleRoom, touch } from './samples';

/**
 * What the fitting room shows: the game itself. Everything here reads its look with `useWorn` like in a match, so what is tried on is exactly
 * what will be worn. Nothing leaves the phone and nothing counts.
 */
export function FittingStage({ gameId, slot, onLeave }: { gameId: string; slot: string; onLeave: () => void }) {
  if (slot === 'victory') return <Podium gameId={gameId} />;
  if (gameId === 'racing') return <Showroom />;
  if (gameId === 'subway') return <Ride />;
  if (gameId === 'okey') return <OkeyTable />;
  if (gameId === 'nightfall') return slot === 'crosshair' ? <Crosshair /> : <Rifle />;
  if (SAMPLES[gameId]) return <Sampled gameId={gameId} onLeave={onLeave} />;
  return <Match gameId={gameId} onLeave={onLeave} />;
}

const STILL = require('../../../../../assets/nightfall/hero.jpg') as number;
const PLAIN = { quality: 'auto', resolution: 'auto', fps: '60', showFps: false } as const;

function useMe(): Person {
  const t = useT();
  const id = useCurrentUserId();
  return useMemo(() => ({ id: id ?? 'me', username: 'me', displayName: t('games.results.you'), avatarUrl: null }), [id, t]);
}

/** A real match against the computer with its clock standing still while it is my turn; it begins again when it is over. */
function Match({ gameId, onLeave }: { gameId: string; onLeave: () => void }) {
  const t = useT();
  const me = useMe();
  const module = gameRegistry.get(gameId)?.module;
  const manifest = GAME_MANIFESTS.find((m) => m.id === gameId);
  const [round, setRound] = useState(0);
  const setup = useMemo<LocalSetup | null>(() => {
    if (!manifest) return null;
    const least = Math.max(module?.practice?.opponents ?? 0, manifest.minPlayers - 1, 1);
    return { gameId, me, bots: pickBots(Math.min(least, manifest.maxPlayers - 1), 'easy'), settings: defaultSettings(gameId), clock: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `round` deals a new match
  }, [gameId, me, manifest, module, round]);
  const { snapshot, offset, act } = useLocalMatch(setup);
  if (!module || !snapshot?.session) return null;
  const running = snapshot.room.status === 'in_progress';
  return (
    <>
      <module.View key={round} fitting snapshot={snapshot} session={snapshot.session} me={me.id} playing={running} offset={offset} act={act} pending={false} onLeave={onLeave} />
      {running ? null : <View style={styles.again}><Button label={t('gameShop.tryAgain')} icon="play" onPress={() => setRound((n) => n + 1)} /></View>}
    </>
  );
}

/** The three games of the database: a moment of a match that answers to a touch. */
function Sampled({ gameId, onLeave }: { gameId: string; onLeave: () => void }) {
  const me = useMe();
  const t = useT();
  const module = gameRegistry.get(gameId)?.module;
  const people = useMemo(() => [me, ...pickBots(gameId === 'memory' ? 1 : gameId === 'trivia' ? 3 : 2, 'easy').map((b) => b.person)], [me, gameId]);
  const [state, setState] = useState(() => ({ s: SAMPLES[gameId]!(people.map((p) => p.id), (word) => t(`gameShop.sample.${word}`)), v: 1 }));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The clock of the round runs and begins again.
  const span = Number(state.s.view.seconds) * 1000;
  const [until, setUntil] = useState(() => Date.now() + span);
  useEffect(() => { const id = setInterval(() => setUntil(Date.now() + span), span); return () => clearInterval(id); }, [span]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const act = useCallback(async (action: GameAction): Promise<string | null> => {
    if (timer.current) return null;
    const next = touch(gameId, state.s, action, me.id);
    if (!next) return null;
    setState((p) => ({ s: next.now, v: p.v + 1 }));
    timer.current = setTimeout(() => { timer.current = null; setState((p) => ({ s: next.later, v: p.v + 1 })); }, 1800);
    return null;
  }, [gameId, me.id, state.s]);
  const room = useMemo(() => sampleRoom(gameId, state.s, people, state.v, until), [gameId, state, people, until]);
  if (!module) return null;
  return <module.View snapshot={room.snapshot} session={room.session} me={me.id} playing offset={0} act={act} pending={false} onLeave={onLeave} />;
}

/** The winners' steps with my show above them. */
function Podium({ gameId }: { gameId: string }) {
  const t = useT();
  const me = useMe();
  const { victory } = useWorn(gameId);
  const others = useMemo(() => pickBots(2, 'easy'), []);
  const [run, setRun] = useState(0);
  return (
    <View style={styles.podium}>
      <ResultStage
        key={`${victory}|${run}`} title={t('games.results.youWon')} subtitle={t('gameShop.tryPodium')}
        entries={[{ userId: me.id, name: me.displayName ?? '', avatarUrl: null, score: 320, rank: 1, isMe: true }, ...others.map((o, i) => ({ userId: o.person.id, name: o.person.displayName ?? '', avatarUrl: null, score: 210 - i * 60, rank: i + 2, isMe: false }))]}
      />
      <Button label={t('gameShop.watch')} icon="play" variant="secondary" onPress={() => setRun((n) => n + 1)} />
    </View>
  );
}

const PAINT_INDEX: Readonly<Record<string, number>> = Object.fromEntries(REWARD_ITEMS.map((i) => [i.id.replace('racing_paint_', ''), i.ref]));

function Showroom() {
  const t = useT();
  const reduce = useReducedMotion();
  const w = useWorn('racing');
  const shape = [w.vehicle ?? DEFAULT_VEHICLE_ID, w.paint ?? '', w.wheels ?? 'plain', w.livery ?? 'plain', w.neon ?? 'none'].join('|');
  const build = useCallback((renderer: THREE.WebGLRenderer) => {
    const [vehicle, paint, wheels, livery, neon] = shape.split('|') as [string, string, string, string, string];
    return buildCarStand(renderer, { vehicle, paint: PAINT_INDEX[paint] ?? 0, style: { wheels, livery, neon }, motion: !reduce });
  }, [shape, reduce]);
  return <Stage3D key={shape} build={build} options={PLAIN} part="shop" label={t('gameShop.tryCar')} />;
}

function Rifle() {
  const t = useT();
  const reduce = useReducedMotion();
  const finish = useWorn('nightfall').weapon ?? 'steel';
  const build = useCallback((renderer: THREE.WebGLRenderer, quality: { reflections: boolean }) => buildWeaponStand(renderer, quality, { finish, motion: !reduce }), [finish, reduce]);
  return <Stage3D key={finish} build={build} options={PLAIN} part="shop" label={t('gameShop.tryRifle')} />;
}

/** The crosshair over the harbour of NIGHTFALL, breathing as it does while walking. */
function Crosshair() {
  const t = useT();
  const c = CROSSHAIRS[useWorn('nightfall').crosshair ?? ''];
  const reduce = useReducedMotion();
  const [reach, setReach] = useState(16);
  useEffect(() => {
    if (reduce) return;
    const from = Date.now();
    const id = setInterval(() => setReach(16 + Math.max(0, Math.sin((Date.now() - from) / 420)) * 12), 40);
    return () => clearInterval(id);
  }, [reduce]);
  return (
    <View style={styles.fill} accessible accessibilityLabel={t('gameShop.tryCross')}>
      <Image source={STILL} resizeMode="cover" style={[styles.fill, { width: '100%', height: '100%' }]} accessibilityIgnoresInvertColors />
      <View style={{ position: 'absolute', left: '50%', top: '50%' }}>{c ? <CrossArt shape={c.shape} color={c.color} reach={reach} /> : null}</View>
    </View>
  );
}

/** Rüzgâr Kuryeleri: the courier of my last ride sets off in the suit and with the light that are tried on. */
const TRY_SETUP = { course: 'canyon', level: 'easy', seed: 11 } as const;
function Ride() {
  const { choice } = useRideChoice();
  const held = useRef({ left: false, right: false });
  const begun = useRef<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const again = useCallback(() => { begun.current = null; setAttempt((n) => n + 1); }, []);
  const none = useCallback(() => [], []);
  return (
    <RaceStage
      key={attempt} attempt={0} setup={TRY_SETUP} rider={choice.rider} held={held} others={none} hints={false} auto
      raceClock={() => (begun.current === null ? null : (Date.now() - begun.current) / 1000)}
      onStatus={(s) => { if (s === 'ready') begun.current ??= Date.now() + 400; }}
      onState={() => {}} onFinish={again} onOut={again}
    />
  );
}

function OkeyTable() {
  const t = useT();
  const [failed, setFailed] = useState(false);
  if (failed) return <EmptyState icon="gamepad" title={t('gameShop.tryFailed')} />;
  return <OkeyDisplay onFailed={() => setFailed(true)} />;
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  again: { position: 'absolute', left: 24, right: 24, bottom: 20 },
  podium: { flex: 1, justifyContent: 'center', gap: 16, paddingHorizontal: 16 },
});
