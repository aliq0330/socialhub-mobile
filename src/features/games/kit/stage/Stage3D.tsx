import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import * as THREE from 'three';

import { SceneView, SAVING, assertWebGL2, classBelow, knownPhoneClass, lowPowerNow, memoryWasShort, onPictureAsked, phoneClass, phoneWasSlow, pictureAsked, useLowPower, takeRules, watchView, withWebGL2Context, type Parts, type PhoneClass, type ViewWatch } from '@/core/gl';
import { halveLarge } from '@/core/gl/halve';
import { useT } from '@/core/i18n';
import { useGameLook, useTheme } from '@/core/theme';
import { Button, Spinner, Text } from '@/shared/components';

import { frameGap, surfaceOf, type GameOptions } from '../options';

import { bufferOf, pictureCost, screenQueueOf } from './frameCost';
import { createFinish, type Finish, type FinishLook } from './ultra';
import { lens } from '../arena/zoom';
import type { OrbitCamera } from './orbit';
import { fitScale, LEAST_FIT } from './pace';
import { plainScene, uncoated } from './plain';
import { planName, planOf, shareOf } from './plan';
import { createRelief, easedShare, startsCalm, type ReliefWatch } from './relief';
import type { ScreenQueue } from './screenQueue';
import { SETTLE_MS } from './settle';
import { showingAll } from './warm';

/** What a game's 3D scene gives the stage. The stage owns the graphics context, the frame loop, the touches and the picture quality. */
export interface StageScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The player's camera, if they may move it. */
  orbit?: Pick<OrbitCamera, 'begin' | 'drag' | 'pinch' | 'step'>;
  /** Moves everything on by `dt` seconds; true = something still moves, draw the next picture too. */
  update(dt: number): boolean;
  /** Size of the picture in points. */
  resize?(width: number, height: number): void;
  /** A tap at -1..1 screen coordinates. */
  tap?(at: THREE.Vector2): void;
  /** One finger drags something of the game (a cue, a ball) instead of the camera: return true from `start` to take it. */
  grab?: { start(at: THREE.Vector2): boolean; move(at: THREE.Vector2): void; end(at: THREE.Vector2, velocity: { x: number; y: number }): void };
  /** This phone cannot carry the whole picture: leave out what is only beautiful (mirrors, beams of light). Asked for at most once. */
  lighten?(): void;
  /** How "Ultra" finishes the picture; only from a scene that was built with `ultra`. */
  finish?: FinishLook;
  dispose(): void;
}

export interface StageHandle {
  /** Something changed: draw again (and go on while `update` says so). */
  wake(): void;
}

interface Props {
  build: (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number; ultra?: boolean }) => Promise<StageScene>;
  options: Pick<GameOptions, 'quality' | 'resolution' | 'fps' | 'showFps'> & { zoom?: number };
  /** Called once the first picture can be drawn. */
  onReady?: (scene: StageScene) => void;
  ref?: Ref<StageHandle>;
  /** The picture cannot be drawn: the game goes on without it (else the stage says so and offers to try again). */
  onFail?: () => void;
  /**
   * The scene never stands still (Körebe): no fourfold smoothing (RULES.md J.14).
   */
  lively?: boolean;
  /** Most edge smoothing this scene needs (iOS): every step holds the whole picture once more in memory. */
  smoothest?: number;
  /** For screen readers: what is to be seen. */
  label: string;
  /** Which view of the game this is, when it is not the game itself (the waiting room): counted on its own. */
  part?: string;
}

/** Steps of work after the picture itself: leave out what is only beautiful, then 30 even pictures a second instead of 40 uneven ones. */
const LIGHTER = 1;
const CALM = 2;
/** Pictures drawn behind the loading screen before it goes: the first ones are slower than all others. */
const UNSEEN = 4;

/**
 * The 3D view of a game of the kit. Draws only while something moves (a still table costs nothing) and at most as often as the player's limit. How
 * much the picture costs follows the quality, or with `auto` the phone (`plan.ts`); every shader is made ready and the phone measured behind the
 * loading screen, and a phone that still falls behind takes small steps that cost nothing (`relief.ts`). docs/GAME-PERFORMANCE.md.
 */
export function Stage3D({ onReady, onFail, ...rest }: Props) {
  // A callback written in place is a new one each time the view around the stage is drawn: that must not draw the stage again.
  const now = useRef(onReady);
  now.current = onReady;
  const ready = useCallback((s: StageScene) => now.current?.(s), []);
  const fail = useRef(onFail);
  fail.current = onFail;
  const failed = useCallback(() => fail.current?.(), []);
  return <Stage {...rest} onReady={ready} onFail={failed} />;
}

const Stage = memo(function Stage({ build, options, onReady, onFail, ref, label, lively = false, smoothest = Infinity, part }: Props) {
  const t = useT();
  const game = useGameLook()?.id ?? 'kit'; // i18n-ignore: a word for the analytics
  const area = part ? `${game}:${part}` : game;
  // The phone saves power: fewer pictures and pixels, unless the quality was chosen by hand.
  const saving = useLowPower((s) => s.on) && options.quality === 'auto';
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (error !== null) onFail?.(); }, [error, onFail]);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [phone, setPhone] = useState<PhoneClass>(() => knownPhoneClass() ?? 'middle');
  // What this phone can carry of the planned sharpness (measured behind the loading screen), and the steps taken while playing.
  const [fit, setFit] = useState(1);
  const [eased, setEased] = useState(1);
  const plan = planOf(options.quality, phone);
  const scale = size ? Math.max(0.3, shareOf(plan, options.resolution, size, PixelRatio.get()) * (options.resolution === 'auto' ? fit * eased * (saving ? SAVING.share : 1) : 1)) : 1;
  // Smoothing cannot be changed on a living view: it is chosen from what was known when the view was made.
  const smooth = useRef({ attempt: -1, samples: 0 });
  const [fps, setFps] = useState(0);
  const held = useRef<{ gl: ExpoWebGLRenderingContext; renderer: THREE.WebGLRenderer; stage: StageScene; finish: Finish | null; queue: ScreenQueue; relief: ReliefWatch; phone: PhoneClass; watch: ViewWatch } | null>(null);
  const alive = useRef(true);
  const frame = useRef<number | null>(null);
  const last = useRef(0);
  const meter = useRef({ since: 0, frames: 0 });
  const calm = useRef(false);
  /** What the picture before was spent on: the time between two pictures is the earlier one's. */
  const before = useRef<Omit<Parts, 'rest'>>({ rules: 0, scene: 0, draw: 0, chip: 0 });
  const live = useRef({ options, size, onReady, scale, lively, fit, area, saving, part });
  live.current = { options, size, onReady, scale, lively, fit, area, saving, part };
  const buffer = useRef('');
  /** Until when pictures follow one another although nothing moves: the view has just taken another size (`settle.ts`). */
  const settling = useRef(0);
  /** Pictures still to be drawn behind the loading screen. */
  const unseen = useRef(UNSEEN);
  /** How long each of them took to work out, without waiting for the chip. */
  const took = useRef<number[]>([]);

  const reliefOf = useCallback((queue: ScreenQueue, work: number) => createRelief({
    fps: () => (calm.current || lowPowerNow() /* the phone may hold back by itself */ ? 30 : live.current.options.fps === '30' ? 30 : 60), workSteps: CALM, measures: queue.measures, work,
  }), []);

  const loop = useCallback((now: number) => {
    frame.current = null;
    const h = held.current;
    if (!h || !alive.current) return;
    const gap = calm.current || live.current.saving ? 1000 / 30 : frameGap(live.current.options.fps);
    // A little early is fine: waiting for the next screen refresh would halve the rate.
    if (gap > 0 && last.current > 0 && now - last.current < gap - 3) {
      frame.current = requestAnimationFrame(loop);
      return;
    }
    const ms = last.current > 0 ? now - last.current : 0;
    const dt = ms > 0 ? Math.min(0.05, ms / 1000) : 1 / 60;
    last.current = now;
    let more = false;
    let waited = 0;
    const from = performance.now();
    const spent = before.current;
    takeRules();
    try {
      const { gl, renderer, stage, finish } = h;
      const s = live.current.size;
      const { w: bufferW, h: bufferH } = bufferOf(gl, s, live.current.scale);
      const key = `${bufferW}x${bufferH}`;
      if (key !== buffer.current && s) {
        buffer.current = key;
        renderer.setSize(bufferW, bufferH, false);
        finish?.size(bufferW, bufferH);
        stage.camera.aspect = s.w / Math.max(1, s.h);
        stage.resize?.(s.w, s.h);
        stage.camera.updateProjectionMatrix();
        more = true;
      }
      // the distance chosen in the settings, for a game whose camera does not move by it itself
      const near = 1 / lens(live.current.part !== undefined);
      if (stage.camera.zoom !== near) { stage.camera.zoom = near; stage.camera.updateProjectionMatrix(); more = true; }
      more = (stage.orbit?.step(dt) ?? false) || more;
      more = stage.update(dt) || more;
      const moved = performance.now();
      const rules = takeRules();
      waited = h.queue.wait();
      if (finish) finish.draw(stage.scene, stage.camera);
      else renderer.render(stage.scene, stage.camera);
      gl.endFrameEXP();
      before.current = { rules, scene: moved - from - rules, draw: performance.now() - moved - waited, chip: waited };
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    if (unseen.current > 0) {
      took.current.push(performance.now() - from - waited);
      unseen.current = more ? unseen.current - 1 : 0;
      if (unseen.current === 0) {
        if (live.current.lively && live.current.options.quality === 'auto' && live.current.options.fps !== '30' && startsCalm(took.current)) {
          h.stage.lighten?.();
          calm.current = true;
          h.relief = reliefOf(h.queue, CALM);
        }
        took.current = [];
        // What the building left behind is swept up now, and not as a stop while somebody plays (Hermes has `gc` for everybody).
        (globalThis as { gc?: () => void }).gc?.();
        last.current = 0; h.watch.ready(); setReady(true);
      }
      frame.current = requestAnimationFrame(loop);
      return;
    }
    h.watch.frame(ms, calm.current || live.current.saving || live.current.options.fps === '30' ? 30 : 60, spent);
    const m = meter.current;
    m.frames += 1;
    if (m.since === 0) m.since = now;
    else if (now - m.since >= 1000) {
      const rate = (m.frames * 1000) / (now - m.since);
      m.since = now;
      m.frames = 0;
      if (live.current.options.showFps) setFps(Math.round(rate));
    }
    // Slow while things move: a softer picture and less work, never a slower game. A player's own resolution is left alone.
    const step = live.current.options.resolution === 'auto' ? h.relief.frame(ms, waited) : null;
    if (step) {
      setEased(easedShare(step.picture, live.current.fit));
      if (step.work >= LIGHTER) h.stage.lighten?.();
      calm.current = step.work >= CALM;
    } else if (h.relief.spent && live.current.options.quality === 'auto') phoneWasSlow(h.phone);
    if (more || performance.now() < settling.current || pictureAsked()) frame.current = requestAnimationFrame(loop);
    else {
      last.current = 0;
      meter.current = { since: 0, frames: 0 };
    }
  }, []);

  const wake = useCallback(() => {
    if (frame.current === null && held.current) frame.current = requestAnimationFrame(loop);
  }, [loop]);
  useImperativeHandle(ref, () => ({ wake }), [wake]);
  useEffect(() => onPictureAsked(wake), [wake]);
  useEffect(() => {
    // The drawing buffer follows a size change a moment later.
    settling.current = performance.now() + SETTLE_MS;
    wake();
  }, [size, scale, ready, options.zoom, wake]);

  /** Which start is the current one: a scene still being built for an earlier one is thrown away. */
  const turn = useRef(0);
  const release = useCallback(() => {
    turn.current += 1;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    held.current?.watch.close();
    held.current?.stage.dispose();
    held.current?.finish?.dispose();
    held.current?.renderer.dispose();
    held.current = null;
    buffer.current = '';
    last.current = 0;
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; release(); };
  }, [release]);

  const again = useCallback(() => { release(); setError(null); setReady(false); setFit(1); setEased(1); setAttempt((n) => n + 1); }, [release]);
  // Another quality chosen in the settings: the scene is built for it at once (by the player's own hand only, never by itself).
  const chosen = useRef(options.quality);
  useEffect(() => {
    if (chosen.current === options.quality) return;
    chosen.current = options.quality;
    again();
  }, [options.quality, again]);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    const mine = turn.current;
    const gone = () => !alive.current || turn.current !== mine;
    void (async () => {
      try {
        const watch = watchView(live.current.area, () => {
          const { options: o, saving: less } = live.current;
          const h = held.current;
          return { level: planName(o.quality, h?.phone ?? 'middle'), auto: o.quality === 'auto', want: calm.current || less || o.fps === '30' ? 30 : 60, eased: h ? h.relief.now.picture + h.relief.now.work : 0 };
        });
        const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
          width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight,
        }) as HTMLCanvasElement;
        assertWebGL2(gl);
        const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, powerPreference: 'high-performance' }));
        renderer.setPixelRatio(1);
        // Asking for a shader's messages waits for the graphics thread, several times per shader.
        renderer.debug.checkShaderErrors = __DEV__;
        let is = await phoneClass(gl);
        if (gone()) { renderer.dispose(); return; }
        setPhone(is);
        const { quality, resolution } = live.current.options;
        let wanted = planOf(quality, is);
        const stage = await build(renderer, { reflections: !wanted.plain, detail: wanted.detail, ultra: wanted.ultra ?? false });
        if (gone()) { stage.dispose(); renderer.dispose(); return; }
        const s = live.current.size ?? { w: 1, h: 1 };
        let finish: Finish | null = null;
        const render = () => { if (finish) finish.draw(stage.scene, stage.camera); else renderer.render(stage.scene, stage.camera); };
        const draw = () => { render(); gl.endFrameEXP(); };
        const sized = (share: number) => {
          const b = bufferOf(gl, s, share);
          renderer.setSize(b.w, b.h, false);
          finish?.size(b.w, b.h);
        };
        const prepare = () => {
          if (wanted.plain || (quality === 'auto' && memoryWasShort())) halveLarge(renderer, stage.scene);
          if (wanted.plain) plainScene(stage.scene); else if (!wanted.coat) uncoated(stage.scene);
          sized(shareOf(wanted, resolution, s, PixelRatio.get()));
          if (stage.finish && !finish) {
            const b = renderer.getDrawingBufferSize(new THREE.Vector2());
            finish = createFinish(renderer, b.x, b.y, stage.finish);
            if (finish) render();
            // A phone that gets a black picture this way still shows the game, as High does.
            if (finish && !finish.works()) { finish.dispose(); finish = null; renderer.setRenderTarget(null); }
          }
          showingAll(stage.scene, draw);
          // Asking a shader for its inputs waits for the chip once: now, not when its thing is seen for the first time.
          for (const p of (renderer.info.programs ?? []) as unknown as { getUniforms(): unknown; getAttributes(): unknown }[]) { p.getUniforms(); p.getAttributes(); }
        };
        stage.camera.aspect = s.w / Math.max(1, s.h);
        stage.resize?.(s.w, s.h);
        stage.camera.updateProjectionMatrix();
        stage.orbit?.step(1 / 60);
        stage.update(1 / 60);
        prepare();
        let share = 1;
        if (resolution === 'auto') {
          const cost = () => { const ms = pictureCost(gl, draw); return ms === null ? 1 : fitScale(ms); };
          share = cost();
          if (share <= LEAST_FIT && quality === 'auto' && is !== 'weak') {
            // Slower than its name promises: the simpler picture, now, while nobody plays yet.
            is = classBelow(is);
            setPhone(is);
            wanted = planOf(quality, is);
            stage.lighten?.();
            // The view gets its new size first.
            await new Promise((r) => setTimeout(r, 80));
            if (gone()) { stage.dispose(); renderer.dispose(); return; }
            prepare();
            share = cost();
          }
          if (share <= LEAST_FIT) stage.lighten?.();
        }
        setFit(share);
        setEased(1);
        calm.current = false;
        const queue = screenQueueOf(gl);
        const relief = reliefOf(queue, 0);
        // The view takes its new size while the loading screen still covers it.
        if (share !== 1) await new Promise((r) => setTimeout(r, 80));
        if (gone()) { stage.dispose(); renderer.dispose(); return; }
        held.current = { gl, renderer, stage, finish, queue, relief, phone: is, watch };
        unseen.current = UNSEEN;
        took.current = [];
        live.current.onReady?.(stage);
        wake();
      } catch (e) {
        if (!gone()) setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [build, wake]);

  const at = (x: number, y: number): THREE.Vector2 => {
    const s = live.current.size;
    return s ? new THREE.Vector2((x / s.w) * 2 - 1, 1 - (y / s.h) * 2) : new THREE.Vector2();
  };
  const grabbing = useRef(false);
  const onTap = (x: number, y: number) => { held.current?.stage.tap?.(at(x, y)); wake(); };
  const onStart = (x: number, y: number) => {
    const s = held.current?.stage;
    grabbing.current = s?.grab?.start(at(x, y)) ?? false;
    if (!grabbing.current) s?.orbit?.begin();
    wake();
  };
  const onMove = (x: number, y: number, dx: number, dy: number) => {
    const s = held.current?.stage;
    const z = live.current.size;
    if (!s || !z) return;
    if (grabbing.current) s.grab?.move(at(x, y));
    else s.orbit?.drag(dx / z.w, dy / z.h);
    wake();
  };
  const onEnd = (x: number, y: number, vx: number, vy: number) => {
    const z = live.current.size;
    if (grabbing.current && z) held.current?.stage.grab?.end(at(x, y), { x: vx / z.w, y: -vy / z.h });
    grabbing.current = false;
    wake();
  };
  const onPinch = (phase: 0 | 1, s: number) => {
    const o = held.current?.stage.orbit;
    if (!o || grabbing.current) return;
    if (phase === 0) o.begin(); else o.pinch(s);
    wake();
  };
  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    minDistance: 8,
    onActivate: (e) => onStart(e.x - e.translationX, e.y - e.translationY),
    onUpdate: (e) => onMove(e.x, e.y, e.translationX, e.translationY),
    onDeactivate: (e) => onEnd(e.x, e.y, e.velocityX, e.velocityY),
  });
  const pinch = usePinchGesture({ runOnJS: true, onActivate: () => onPinch(0, 1), onUpdate: (e) => onPinch(1, e.scale) });
  const tap = useTapGesture({ runOnJS: true, maxDistance: 8, onActivate: (e) => onTap(e.x, e.y) });
  // All three listen at once: a tap that has to wait until the pinch gives up never fires with one finger. The distances keep tap and drag apart.
  const gesture = useSimultaneousGestures(pan, pinch, tap);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };

  if (error) {
    return (
      <View style={[styles.fill, styles.center]} accessibilityRole="alert">
        <Text variant="body" style={styles.error}>{error}</Text>
        <Button label={t('arcade.kit.retry3d')} compact onPress={again} />
      </View>
    );
  }
  if (smooth.current.attempt !== attempt) smooth.current = { attempt, samples: Platform.OS !== 'ios' ? 0 : Math.min(smoothest, lively ? plan.smoothLively : plan.smooth) };
  // A smaller drawing buffer, stretched to the full size: the view itself is laid out small and scaled up.
  const small = size ? surfaceOf(size, scale, 1) : null;
  const inner = size && small ? { position: 'absolute' as const, left: 0, top: 0, width: small.w, height: small.h, transformOrigin: 'top left' as const, transform: [{ scaleX: size.w / small.w }, { scaleY: size.h / small.h }] } : null;
  return (
    <GestureHandlerRootView style={styles.fill}>
    <GestureDetector gesture={gesture}>
      <View style={[styles.fill, styles.clip]} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} collapsable={false}>
        {inner ? <SceneView key={attempt} style={inner} onContextCreate={onContextCreate} msaaSamples={smooth.current.samples} /> : null}
        {ready ? null : (
          <View style={[styles.fill, styles.center, { backgroundColor: colors.background }]} pointerEvents="none">
            <Spinner />
            <Text variant="caption" tone="secondary">{t('arcade.kit.loading3d')}</Text>
          </View>
        )}
        {options.showFps && ready ? <View style={[styles.fps, { backgroundColor: colors.hud }]} pointerEvents="none"><Text variant="caption" style={{ color: colors.onHud }}>{t('arcade.kit.fpsNow', { fps, scale: Math.round(scale * 100) })}</Text></View> : null}
      </View>
    </GestureDetector>
    </GestureHandlerRootView>
  );
});

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  clip: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  error: { textAlign: 'center' },
  fps: { position: 'absolute', left: 8, bottom: 8, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
});
