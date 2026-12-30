import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as THREE from 'three';

import { SAVING, assertWebGL2, classBelow, knownPhoneClass, lowPowerNow, phoneClass, phoneWasSlow, useLowPower, watchView, withWebGL2Context, type PhoneClass, type ViewWatch } from '@/core/gl';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useWorn } from '@/features/rewards';
import { Text } from '@/shared/components';

import { setZoom } from '../../../kit/arena/zoom';
import { surfaceOf, type FpsLimit } from '../../../kit/options';
import { usePictureOptions } from '../../../kit/PictureSheet';
import { bufferOf, pictureCost, screenQueueOf } from '../../../kit/stage/frameCost';
import { fitScale, LEAST_FIT, tooEarly } from '../../../kit/stage/pace';
import { plainScene } from '../../../kit/stage/plain';
import { planName, planOf, shareOf } from '../../../kit/stage/plan';
import { createRelief, easedShare } from '../../../kit/stage/relief';
import { showingAll } from '../../../kit/stage/warm';
import { useOptionsRead } from '../../../kit/useGameOptions';
import type { CourseId, RiderId } from '../engine/rules';
import type { Run } from '../engine/sim';
import { createView, type DrawOptions, type SubwayView } from '../rendering/view';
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
export type Draw = (run: Run, options?: DrawOptions) => void;

interface Props {
  /** The world, who rides through it and who rides against. Another world is built when it changes (never during a run). */
  course: CourseId;
  rider: RiderId;
  rival: RiderId;
  /** The run to show while everything is made ready. */
  first: () => Run;
  /** One turn of the game: `dt` seconds since the last one (0 after a pause). Answers false when the game stands still and no time may be missed. */
  tick: (now: number, dt: number, draw: Draw) => boolean;
  onReady: () => void;
  onStatus: (status: GameStatus, error: string | null) => void;
  /** The film behind the home page: 30 pictures a second are enough. */
  resting?: boolean;
  /** Bumped to rebuild after an error. */
  attempt: number;
}

/**
 * The 3D view of Rüzgâr Kuryeleri, alone and in a race: graphics context, sharpness and frame loop (the rules of every 3D game that always moves,
 * RULES.md J.14, docs/GAME-PERFORMANCE.md). How much the picture costs follows the player's settings or the phone; it is measured behind the
 * loading card and given up in small steps while playing, never by building the world again.
 */
export function SubwaySurface(props: Props) {
  const { attempt } = props;
  const t = useT();
  const { colors } = useTheme();
  const { options } = usePictureOptions('subway');
  const read = useOptionsRead('subway');
  // The distance of the camera is read in every picture: a change is seen at once.
  useLayoutEffect(() => setZoom(options.zoom), [options.zoom]);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [phone, setPhone] = useState<PhoneClass>(() => knownPhoneClass() ?? 'middle');
  const [fit, setFit] = useState(1);
  const [eased, setEased] = useState(1);
  const [fps, setFps] = useState(0);
  /** What I wear. */
  const skins = useWorn('subway');
  const live = useRef({ ...props, size, options, skins, fit, scale: 1 });
  const shareNow = (is: PhoneClass): number => {
    if (!live.current.size) return 1;
    const { quality, resolution } = live.current.options;
    const share = shareOf(planOf(quality, is), resolution, live.current.size, PixelRatio.get());
    return resolution === 'auto' && quality !== 'high' ? Math.min(MOST_BY_ITSELF, share) : share;
  };
  live.current = { ...props, size, options, skins, fit, scale: 1 };
  // The phone saves power: fewer pixels and pictures, unless the quality was chosen by hand.
  const saving = useLowPower((s) => s.on) && options.quality === 'auto';
  const scale = shareNow(phone) * (options.resolution === 'auto' ? fit * eased * (saving ? SAVING.share : 1) : 1);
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
    let renderer: THREE.WebGLRenderer | null = null;
    let watch: ViewWatch | null = null;
    live.current.onStatus('loading', null);
    const fail = (e: unknown) => live.current.onStatus('error', e instanceof Error ? e.message : String(e));
    const start = async () => {
      const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
        width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight,
      }) as HTMLCanvasElement;
      assertWebGL2(gl);
      const drawer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' }));
      renderer = drawer;
      drawer.setPixelRatio(1);
      // Asking for a shader's messages waits for the graphics thread, several times per shader.
      drawer.debug.checkShaderErrors = __DEV__;
      let is = await phoneClass(gl);
      if (!alive) return;
      setPhone(is);
      let made: SubwayView;
      let relief: ReturnType<typeof createRelief>;
      let calm = false;
      const rate = () => (calm || live.current.resting || (lowPowerNow() && live.current.options.quality === 'auto') ? 30 : RATE[live.current.options.fps]);
      const queue = screenQueueOf(gl);
      watch = watchView('subway', () => ({ level: planName(live.current.options.quality, is), auto: live.current.options.quality === 'auto', want: Math.min(60, rate() || 60), eased: relief.now.picture + relief.now.work }));
      const styleOf = () => ({ suit: live.current.skins.suit ?? PLAIN_RIDER.suit, jet: live.current.skins.jet ?? PLAIN_RIDER.jet });
      const whoOf = () => `${live.current.rider}|${live.current.rival}|${styleOf().suit}|${styleOf().jet}`;
      let course: CourseId = live.current.course;
      let who = '';
      let buffer = '';
      /** Builds the world of the chosen course and finds out how finely this phone can draw it. */
      const build = async (): Promise<boolean> => {
        course = live.current.course;
        who = whoOf();
        view?.dispose();
        const { options: o } = live.current;
        const plan = planOf(o.quality, is);
        const first = bufferOf(gl, live.current.size, shareNow(is));
        made = createView(drawer, first.w, first.h, { course, rider: live.current.rider, rival: live.current.rival, style: styleOf(), plain: plan.plain });
        made.calm = o.calmMotion;
        view = made;
        const run = live.current.first();
        const draw = () => { made.draw(run); gl.endFrameEXP(); };
        const cost = () => { const ms = pictureCost(gl, draw); return ms === null ? 1 : fitScale(ms); };
        if (plan.plain) plainScene(made.scene);
        draw();
        showingAll(made.scene, () => { made.warm(); gl.endFrameEXP(); });
        let share = 1;
        if (o.resolution === 'auto') {
          share = cost();
          if (share <= LEAST_FIT && o.quality === 'auto' && is !== 'weak') {
            // Slower than its name promises: the simpler picture, now, while nobody plays yet.
            is = classBelow(is);
            setPhone(is);
            if (planOf(o.quality, is).plain) { plainScene(made.scene); made.lighten(); }
            await new Promise((r) => setTimeout(r, 80));
            if (!alive) return false;
            const b = bufferOf(gl, live.current.size, shareNow(is));
            made.resize(b.w, b.h);
            showingAll(made.scene, () => { made.warm(); gl.endFrameEXP(); });
            share = cost();
          }
          if (share <= LEAST_FIT) made.lighten();
        }
        if (!alive) return false;
        setFit(share);
        setEased(1);
        calm = false;
        buffer = '';
        relief = createRelief({ fps: () => rate() || 60, workSteps: CALM, measures: queue.measures });
        live.current.onStatus('ready', null);
        return true;
      };
      if (!(await build())) return;
      watch.ready();
      live.current.onReady();
      let last = 0;
      let clock = 0;
      let waited = 0;
      let building = false;
      let shown = { since: 0, frames: 0 };
      const paint: Draw = (g, options) => {
        waited = queue.wait();
        made.draw(g, options);
        gl.endFrameEXP();
      };
      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        if (building) return;
        if (live.current.course !== course) {
          building = true;
          clock = 0;
          live.current.onStatus('loading', null);
          // The card says so first: building a world is one long step.
          setTimeout(() => { if (alive) build().then(() => { building = false; }, (e: unknown) => { if (alive) { alive = false; fail(e); } }); }, 60);
          return;
        }
        if (who !== whoOf()) { who = whoOf(); made.setRider(live.current.rider, styleOf(), live.current.rival); }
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
        // The film behind the home page is no game.
        if (clock > 0 && !live.current.resting) watch?.frame(ms);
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
    // Let the "the world is being built" card paint first: building the world is one long synchronous step.
    const first = setTimeout(() => { if (alive) start().catch((e: unknown) => { if (alive) fail(e); }); }, 60);
    stop.current = () => {
      alive = false;
      clearTimeout(first);
      cancelAnimationFrame(raf);
      watch?.close();
      view?.dispose();
      view = null;
      renderer?.dispose();
      renderer = null;
    };
  }, []);

  const small = size ? surfaceOf(size, scale, 1) : null;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size && small && read ? (
        <GLView
          // Another quality is a new picture; it can only be chosen on the home page.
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
