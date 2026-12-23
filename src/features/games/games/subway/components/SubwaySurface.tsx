import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { assertWebGL2, classBelow, knownPhoneClass, phoneClass, phoneWasSlow, withWebGL2Context, type PhoneClass } from '@/core/gl';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useWorn } from '@/features/rewards';
import { Text } from '@/shared/components';

import { surfaceOf, type FpsLimit } from '../../../kit/options';
import { usePictureOptions } from '../../../kit/PictureSheet';
import { bufferOf, pictureCost, screenQueueOf } from '../../../kit/stage/frameCost';
import { fitScale, LEAST_FIT, tooEarly } from '../../../kit/stage/pace';
import { plainScene } from '../../../kit/stage/plain';
import { planOf, shareOf } from '../../../kit/stage/plan';
import { createRelief, easedShare } from '../../../kit/stage/relief';
import { showingAll } from '../../../kit/stage/warm';
import { useOptionsRead } from '../../../kit/useGameOptions';
import type { Run } from '../engine/sim';
import { createView, type OtherRider, type SubwayView } from '../rendering/view';
import { PLAIN_RIDER } from '../skins';

export type GameStatus = 'loading' | 'ready' | 'error';

/**
 * The most the picture is drawn with by itself (share of the screen's pixels, each side): the world has large transparent sky and cloud layers.
 * More only when the player asks for it.
 */
const MOST_BY_ITSELF = 0.7;
const LIGHTER = 1;
const CALM = 2;
const RATE: Readonly<Record<FpsLimit, number>> = { 30: 30, 60: 60, max: 0 };

/** Draws one picture of a run. */
export type Draw = (run: Run, live?: boolean, others?: readonly OtherRider[]) => void;

interface Props {
  /** The run to show while everything is made ready. */
  first: () => Run;
  /** One turn of the game: `dt` seconds since the last one (0 after a pause). Answers false when the game stands still and no time may be missed. */
  tick: (now: number, dt: number, draw: Draw) => boolean;
  onReady: () => void;
  onStatus: (status: GameStatus, error: string | null) => void;
  /** Bumped to rebuild after an error. */
  attempt: number;
}

/**
 * The 3D view of the Subway Game, alone and in a race: graphics context, sharpness and frame loop (the rules of every 3D game that always moves,
 * RULES.md J.14, docs/GAME-PERFORMANCE.md). How much the picture costs follows the player's settings or the phone; it is measured behind the
 * loading card and given up in small steps while playing, never by building the city again.
 */
export function SubwaySurface(props: Props) {
  const { attempt } = props;
  const t = useT();
  const { colors } = useTheme();
  const { options } = usePictureOptions('subway');
  const read = useOptionsRead('subway');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [phone, setPhone] = useState<PhoneClass>(() => knownPhoneClass() ?? 'middle');
  const [fit, setFit] = useState(1);
  const [eased, setEased] = useState(1);
  const [fps, setFps] = useState(0);
  /** What I wear, read when the picture is built (never built again for a skin in the middle of a run). */
  const skins = useWorn('subway');
  const live = useRef({ ...props, size, options, skins, fit, scale: 1 });
  const shareNow = (is: PhoneClass): number => {
    if (!live.current.size) return 1;
    const { quality, resolution } = live.current.options;
    const share = shareOf(planOf(quality, is), resolution, live.current.size, PixelRatio.get());
    return resolution === 'auto' && quality !== 'high' ? Math.min(MOST_BY_ITSELF, share) : share;
  };
  live.current = { ...props, size, options, skins, fit, scale: 1 };
  const scale = shareNow(phone) * (options.resolution === 'auto' ? fit * eased : 1);
  live.current.scale = scale;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => { stop.current?.(); stop.current = null; }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    stop.current?.();
    let alive = true;
    let raf = 0;
    let view: SubwayView | null = null;
    live.current.onStatus('loading', null);
    const fail = (e: unknown) => live.current.onStatus('error', e instanceof Error ? e.message : String(e));
    const start = async () => {
      const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
        width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight,
      }) as HTMLCanvasElement;
      assertWebGL2(gl);
      const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' }));
      renderer.setPixelRatio(1);
      // Asking for a shader's messages waits for the graphics thread, several times per shader.
      renderer.debug.checkShaderErrors = __DEV__;
      let is = await phoneClass(gl);
      if (!alive) { renderer.dispose(); return; }
      setPhone(is);
      const { options: o, skins: worn } = live.current;
      const plan = planOf(o.quality, is);
      const first = bufferOf(gl, live.current.size, shareNow(is));
      const made = createView(renderer, first.w, first.h, { suit: worn.suit ?? PLAIN_RIDER.suit, jet: worn.jet ?? PLAIN_RIDER.jet }, plan.plain);
      view = made;
      const run = live.current.first();
      const draw = () => { made.draw(run, true); gl.endFrameEXP(); };
      const cost = () => { const ms = pictureCost(gl, draw); return ms === null ? 1 : fitScale(ms); };
      if (plan.plain) plainScene(made.scene);
      showingAll(made.scene, draw);
      let share = 1;
      if (o.resolution === 'auto') {
        share = cost();
        if (share <= LEAST_FIT && o.quality === 'auto' && is !== 'weak') {
          // Slower than its name promises: the simpler picture, now, while nobody plays yet.
          is = classBelow(is);
          setPhone(is);
          if (planOf(o.quality, is).plain) { plainScene(made.scene); made.lighten(); }
          await new Promise((r) => setTimeout(r, 80));
          if (!alive) return;
          const b = bufferOf(gl, live.current.size, shareNow(is));
          made.resize(b.w, b.h);
          showingAll(made.scene, draw);
          share = cost();
        }
        if (share <= LEAST_FIT) made.lighten();
      }
      if (!alive) return;
      setFit(share);
      setEased(1);
      let calm = false;
      const rate = () => (calm ? 30 : RATE[live.current.options.fps]);
      const queue = screenQueueOf(gl);
      const relief = createRelief({ fps: () => rate() || 60, workSteps: CALM, measures: queue.measures });
      live.current.onReady();
      live.current.onStatus('ready', null);
      let last = 0;
      let clock = 0;
      let waited = 0;
      let buffer = '';
      let shown = { since: 0, frames: 0 };
      const paint: Draw = (g, own, others) => {
        waited = queue.wait();
        made.draw(g, own, others);
        gl.endFrameEXP();
      };
      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        if (tooEarly(now, last, rate())) return;
        const ms = last > 0 ? now - last : 0;
        last = now;
        try {
          const b = bufferOf(gl, live.current.size, live.current.scale);
          const key = `${b.w}x${b.h}`;
          if (key !== buffer) { buffer = key; made.resize(b.w, b.h); }
          waited = 0;
          clock = live.current.tick(now, clock > 0 ? (now - clock) / 1000 : 0, paint) ? now : 0;
        } catch (e) {
          alive = false;
          fail(e);
          return;
        }
        if (live.current.options.showFps) {
          shown.frames += 1;
          if (now - shown.since >= 1000) { setFps(Math.round((shown.frames * 1000) / (now - shown.since))); shown = { since: now, frames: 0 }; }
        }
        // Slow: a softer picture and less work, never a slower game. A player's own resolution is left alone.
        const step = clock > 0 && live.current.options.resolution === 'auto' ? relief.frame(ms, waited) : null;
        if (step) {
          setEased(easedShare(step.picture, live.current.fit));
          if (step.work >= LIGHTER) made.lighten();
          calm = step.work >= CALM;
        } else if (relief.spent && live.current.options.quality === 'auto') phoneWasSlow(is);
      };
      raf = requestAnimationFrame(loop);
    };
    // Let the "building the city" card paint first: building the world is one long synchronous step.
    const build = setTimeout(() => { if (alive) start().catch((e: unknown) => { if (alive) fail(e); }); }, 60);
    stop.current = () => {
      alive = false;
      clearTimeout(build);
      cancelAnimationFrame(raf);
      view?.dispose();
      view = null;
    };
  }, []);

  const small = size ? surfaceOf(size, scale, 1) : null;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size && small && read ? (
        <GLView
          // Another quality is a new picture; it can only be chosen on the home page, where nothing runs.
          key={`${attempt}-${options.quality}`}
          style={{ position: 'absolute', left: 0, top: 0, width: small.w, height: small.h, transformOrigin: 'top left', transform: [{ scaleX: size.w / small.w }, { scaleY: size.h / small.h }] }}
          onContextCreate={onContextCreate}
          // iOS smooths edges fourfold unless told otherwise: far too much for a picture that always moves.
          msaaSamples={Platform.OS === 'ios' && options.quality === 'high' ? 2 : 0}
        />
      ) : null}
      {options.showFps && fps > 0 ? (
        <View style={[styles.fps, { backgroundColor: colors.hud }]}><Text variant="caption" style={{ color: colors.onHud }}>{t('arcade.kit.fpsNow', { fps, scale: Math.round(scale * 100) })}</Text></View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ fps: { position: 'absolute', left: 8, top: '50%', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 } });
