import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import * as THREE from 'three';

import { SAVING, assertWebGL2, knownPhoneClass, lowPowerNow, phoneClass, useLowPower, watchView, withWebGL2Context, type PhoneClass, type ViewWatch } from '@/core/gl';
import { useT } from '@/core/i18n';
import { Text } from '@/shared/components';

import { frameGap, surfaceOf } from '../../../kit/options';
import { bufferOf, pictureCost, screenQueueOf } from '../../../kit/stage/frameCost';
import { fitScale, tooEarly } from '../../../kit/stage/pace';
import { plainScene } from '../../../kit/stage/plain';
import { planName, planOf, shareOf } from '../../../kit/stage/plan';
import { createRelief, easedShare } from '../../../kit/stage/relief';
import { SETTLE_MS } from '../../../kit/stage/settle';
import { useOptionsRead, usePictureOptions } from '../../../kit/useGameOptions';
import { loadTableAssets } from '../render3d/assets.ts';
import { introTime } from '../render3d/intro.ts';
import { createOkeyScene } from '../render3d/scene.ts';
import type { FocusRel, OkeyScene, SceneFrame, SceneHits, SceneModel } from '../render3d/scene.ts';
import { TABLE_ART } from './art.ts';
import { useOkeySkin } from './skin.ts';

interface Props {
  model: SceneModel;
  frame: SceneFrame;
  /** Where the rack slots, the pile, the corners and the melds are on the screen after each picture (for touch targets). */
  onHits: (hits: SceneHits) => void;
  /** No WebGL 2 or the scene could not be built: the table falls back to 2D. */
  onFailed: () => void;
  /** Play the 2D -> 3D switch animation once the picture is ready (read when the component mounts). */
  intro?: boolean;
  /** The first picture of the animation is drawn (seen from above): the flat table over it may start fading out now. */
  onIntroStart?: () => void;
  /** The animation reached the playing view; touch targets are reported from now on. */
  onIntroEnd?: () => void;
  /** Another player whose melds the camera looks at closely (1 right, 2 across, 3 left), or null for the playing view. */
  focus?: FocusRel | null;
}

/** The 3D table picture (docs/OKEY-3D.md). Drawn when something changes, and frame by frame only while tiles or the camera move; all controls stay React Native. */
export function Table3D({ model, frame, onHits, onFailed, intro, onIntroStart, onIntroEnd, focus }: Props) {
  const t = useT();
  const sceneRef = useRef<OkeyScene | null>(null);
  const glRef = useRef<ExpoWebGLRenderingContext | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const alive = useRef(true);
  const lastFrame = useRef<SceneFrame | null>(null);
  // How much the picture costs: the player's picture settings or the phone (docs/GAME-PERFORMANCE.md).
  const { options } = usePictureOptions('okey');
  const read = useOptionsRead('okey');
  const [phone, setPhone] = useState<PhoneClass>(() => knownPhoneClass() ?? 'middle');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [fit, setFit] = useState(1);
  const [eased, setEased] = useState(1);
  const plan = planOf(options.quality, phone);
  const auto = options.resolution === 'auto';
  // The phone saves power: fewer pixels and pictures, unless the quality was chosen by hand.
  const saving = useLowPower((s) => s.on) && options.quality === 'auto';
  const scale = size ? Math.max(0.3, shareOf(plan, options.resolution, size, PixelRatio.get()) * (auto ? fit * eased * (saving ? SAVING.share : 1) : 1)) : 1;
  const surface = useRef({ size, scale, options, fit, saving });
  surface.current = { size, scale, options, fit, saving };
  /** Smoothing belongs to the view: it is chosen once. */
  const [samples] = useState(() => (Platform.OS === 'ios' ? plan.smooth : 0));
  const pace = useRef<{ queue: ReturnType<typeof screenQueueOf>; relief: ReturnType<typeof createRelief>; last: number; waited: number; watch: ViewWatch } | null>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef({ model, frame, onHits, onFailed, onIntroStart, onIntroEnd });
  latest.current = { model, frame, onHits, onFailed, onIntroStart, onIntroEnd };
  // the switch animation runs while this is true; the tiles and slots move, so no touch targets are reported meanwhile
  const animating = useRef(intro === true);

  const system = useReducedMotion();
  const reduce = system || options.calmMotion;
  const reduceRef = useRef(reduce);
  useEffect(() => { reduceRef.current = reduce; }, [reduce]);
  const loop = useRef<number | null>(null);
  const introStart = useRef<number | null>(null);
  /** Until when pictures follow one another although nothing moves: the view has just taken another size (`kit/stage/settle.ts`). */
  const settling = useRef(0);

  /** One picture: the switch animation's next step, moving tiles and the camera where they are now. Touch targets once all is still. */
  const paint = useCallback((fresh: boolean): boolean => {
    const s = sceneRef.current;
    const gl = glRef.current;
    if (!s || !gl) return false;
    const { model: m, frame: f, onHits: report } = latest.current;
    try {
      const was = lastFrame.current;
      if (f !== was && !(was && JSON.stringify(f) === JSON.stringify(was))) s.setFrame(f);
      lastFrame.current = f;
      let more = false;
      if (animating.current && introStart.current !== null) {
        const ti = introTime(Date.now() - introStart.current);
        s.setIntro(ti);
        if (ti >= 1) {
          animating.current = false;
          s.setMotion(!reduceRef.current);
          latest.current.onIntroEnd?.();
        } else more = true;
        fresh = true;
      }
      if (fresh) s.update(m);
      more = s.tick() || more;
      const buffer = bufferOf(gl, surface.current.size, surface.current.scale);
      if (pace.current) pace.current.waited = pace.current.queue.wait();
      s.render(buffer.w, buffer.h);
      gl.endFrameEXP();
      if (!more && !animating.current) report(s.hits());
      return more;
    } catch {
      latest.current.onFailed();
      return false;
    }
  }, []);

  /** Keep drawing one picture per screen frame while something moves; then stop (no idle frame loop). */
  const kick = useCallback(() => {
    if (loop.current !== null) return;
    if (pace.current) pace.current.last = 0;
    const step = (now: number) => {
      loop.current = null;
      const p = pace.current;
      if (!alive.current || !p) return;
      const gap = surface.current.saving ? 1000 / SAVING.fps : frameGap(surface.current.options.fps);
      if (gap > 0 && tooEarly(now, p.last, 1000 / gap)) { loop.current = requestAnimationFrame(step); return; }
      const ms = p.last > 0 ? now - p.last : 0;
      p.last = now;
      const more = paint(false);
      p.watch.frame(ms);
      // Slow while things move: a softer picture, never a slower game. A player's own resolution is left alone.
      const eased = surface.current.options.resolution === 'auto' ? p.relief.frame(ms, p.waited) : null;
      if (eased) setEased(easedShare(eased.picture, surface.current.fit));
      if (more || performance.now() < settling.current) loop.current = requestAnimationFrame(step);
    };
    loop.current = requestAnimationFrame(step);
  }, [paint]);

  const draw = useCallback(() => { if (paint(true)) kick(); }, [paint, kick]);

  useEffect(() => {
    if (!ready) return;
    draw();
  }, [ready, model, frame, draw]);

  // the drawing buffer follows a size change a moment later: pictures one after another until it has
  useEffect(() => {
    if (!ready) return;
    settling.current = performance.now() + SETTLE_MS;
    kick();
  }, [ready, frame, scale, size, kick]);

  // the 2D -> 3D switch animation (render3d/intro.ts) starts once the first picture is drawn; tiles do not fly meanwhile
  useEffect(() => {
    if (!ready || !animating.current) return;
    latest.current.onIntroStart?.();
    introStart.current = Date.now();
    kick();
  }, [ready, kick]);

  // Reduce Motion: tiles jump to their places
  useEffect(() => {
    if (ready && !animating.current) sceneRef.current?.setMotion(!reduce);
  }, [ready, reduce]);

  // looking at another player's melds (or back): the camera moves there
  useEffect(() => {
    if (!ready) return;
    sceneRef.current?.setFocus(focus ?? null, !reduce);
    kick();
  }, [ready, focus, reduce, kick]);

  useEffect(() => () => { if (loop.current !== null) cancelAnimationFrame(loop.current); loop.current = null; }, []);

  useEffect(() => () => {
    alive.current = false;
    pace.current?.watch.close();
    sceneRef.current?.dispose();
    sceneRef.current = null;
    rendererRef.current?.dispose();
    rendererRef.current = null;
    glRef.current = null;
  }, []);

  /** Read when the table is built; the scene is not built again in the middle of a game. */
  const skin = useOkeySkin();
  const worn = useRef(skin);
  worn.current = skin;
  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    void (async () => {
      try {
        const watch = watchView('okey', () => {
          const { options: o, saving: less } = surface.current;
          return { level: planName(o.quality, knownPhoneClass() ?? 'middle'), auto: o.quality === 'auto', want: less || o.fps === '30' ? 30 : 60, eased: pace.current?.relief.now.picture ?? 0 };
        });
        const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
          width: gl.drawingBufferWidth,
          height: gl.drawingBufferHeight,
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
          clientHeight: gl.drawingBufferHeight,
        }) as HTMLCanvasElement;
        assertWebGL2(gl);
        const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true }));
        renderer.setPixelRatio(1);
        // Asking for a shader's messages waits for the graphics thread, several times per shader.
        renderer.debug.checkShaderErrors = __DEV__;
        rendererRef.current = renderer;
        const [is, assets] = await Promise.all([phoneClass(gl), loadTableAssets()]);
        if (!alive.current) return;
        setPhone(is);
        const { size: view, options: o } = surface.current;
        const wanted = planOf(o.quality, is);
        const start = bufferOf(gl, view, view ? shareOf(wanted, o.resolution, view, PixelRatio.get()) : 1);
        renderer.setSize(start.w, start.h, false);
        const scene = createOkeyScene(renderer, assets, worn.current);
        if (animating.current) { scene.setIntro(0); scene.setMotion(false); }
        if (wanted.plain) plainScene(scene.scene);
        if (o.resolution === 'auto') {
          // Behind the loading words: what one picture costs this phone decides how sharp it is.
          scene.setFrame(latest.current.frame);
          scene.update(latest.current.model);
          const ms = pictureCost(gl, () => { scene.render(start.w, start.h); gl.endFrameEXP(); });
          if (ms !== null) setFit(fitScale(ms));
        }
        const queue = screenQueueOf(gl);
        pace.current = { queue, relief: createRelief({ fps: () => (surface.current.options.fps === '30' || lowPowerNow() ? 30 : 60), workSteps: 0, measures: queue.measures }), last: 0, waited: 0, watch };
        watch.ready();
        sceneRef.current = scene;
        glRef.current = gl;
        setReady(true);
      } catch {
        if (alive.current) latest.current.onFailed();
      }
    })();
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };
  // A smaller drawing buffer, stretched to the full size: the view itself is laid out small and scaled up.
  const small = size ? surfaceOf(size, scale, 1) : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout}>
      {size && small && read ? (
        <GLView
          style={{ position: 'absolute', left: 0, top: 0, width: small.w, height: small.h, transformOrigin: 'top left', transform: [{ scaleX: size.w / small.w }, { scaleY: size.h / small.h }] }}
          onContextCreate={onContextCreate}
          msaaSamples={samples}
        />
      ) : null}
      {ready ? null : (
        <View style={[StyleSheet.absoluteFill, styles.wait]}>
          <Text variant="caption" style={styles.waitText}>{t('okey.table3d.loading')}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wait: { alignItems: 'center', justifyContent: 'center', backgroundColor: TABLE_ART.bgB },
  waitText: { color: TABLE_ART.textDim },
});
