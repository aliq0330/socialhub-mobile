import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Spinner, Text } from '@/shared/components';

import { frameGap, nextScale, startScale, surfaceOf, type GameOptions } from '../options';

import { bufferOf, pictureCost } from './frameCost';
import type { OrbitCamera } from './orbit';
import { fitScale, LEAST_FIT } from './pace';
import { showingAll } from './warm';

/** What a game's 3D scene gives the stage. The stage owns the graphics context, the frame loop, the touches and the picture quality. */
export interface StageScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The player's camera, if they may move it. */
  orbit?: OrbitCamera;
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
  dispose(): void;
}

export interface StageHandle {
  /** Something changed: draw again (and go on while `update` says so). */
  wake(): void;
}

interface Props {
  build: (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }) => Promise<StageScene>;
  options: Pick<GameOptions, 'quality' | 'fps' | 'showFps'>;
  /** Called once the first picture can be drawn. */
  onReady?: (scene: StageScene) => void;
  ref?: Ref<StageHandle>;
  /**
   * The scene never stands still (Körebe): no fourfold smoothing, every shader and picture made ready and the phone measured behind the loading
   * screen, so that nothing has to be made while playing (RULES.md J.14).
   */
  lively?: boolean;
  /** For screen readers: what is to be seen. */
  label: string;
}

/**
 * The 3D view of a table game. Draws only while something moves (a still table costs nothing), at most as often as the player's limit, and with
 * the resolution their phone can keep up with: `auto` measures and steps down by itself.
 */
export const Stage3D = memo(function Stage3D({ build, options, onReady, ref, label, lively = false }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [scale, setScale] = useState(() => startScale(options.quality));
  const [fps, setFps] = useState(0);
  const held = useRef<{ gl: ExpoWebGLRenderingContext; renderer: THREE.WebGLRenderer; stage: StageScene } | null>(null);
  const alive = useRef(true);
  const frame = useRef<number | null>(null);
  const last = useRef(0);
  const meter = useRef({ since: 0, frames: 0, slow: 0 });
  const live = useRef({ options, size, onReady, scale, lively });
  live.current = { options, size, onReady, scale, lively };
  const buffer = useRef('');

  // Another quality chosen in the settings: start from its own scale again.
  useEffect(() => setScale(startScale(options.quality)), [options.quality]);

  const loop = useCallback((now: number) => {
    frame.current = null;
    const h = held.current;
    if (!h || !alive.current) return;
    const gap = frameGap(live.current.options.fps);
    // A little early is fine: waiting for the next screen refresh would halve the rate.
    if (gap > 0 && last.current > 0 && now - last.current < gap - 3) {
      frame.current = requestAnimationFrame(loop);
      return;
    }
    const dt = last.current > 0 ? Math.min(0.05, (now - last.current) / 1000) : 1 / 60;
    last.current = now;
    let more = false;
    try {
      const { gl, renderer, stage } = h;
      const s = live.current.size;
      const { w: bufferW, h: bufferH } = bufferOf(gl, s, live.current.scale);
      const key = `${bufferW}x${bufferH}`;
      if (key !== buffer.current && s) {
        buffer.current = key;
        renderer.setSize(bufferW, bufferH, false);
        stage.camera.aspect = s.w / Math.max(1, s.h);
        stage.resize?.(s.w, s.h);
        stage.camera.updateProjectionMatrix();
        more = true;
      }
      more = (stage.orbit?.step(dt) ?? false) || more;
      more = stage.update(dt) || more;
      renderer.render(stage.scene, stage.camera);
      gl.endFrameEXP();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    const m = meter.current;
    m.frames += 1;
    if (m.since === 0) m.since = now;
    else if (now - m.since >= 1000) {
      const rate = (m.frames * 1000) / (now - m.since);
      m.since = now;
      m.frames = 0;
      if (live.current.options.showFps) setFps(Math.round(rate));
      // Two slow seconds in a row while things move: a softer picture, never a slower game.
      const wanted = gap > 0 ? 1000 / gap : 60;
      const next = live.current.options.quality === 'auto' ? nextScale(live.current.scale, rate, wanted) : null;
      m.slow = next === null ? 0 : m.slow + 1;
      if (next !== null && m.slow >= 2) {
        m.slow = 0;
        if (next <= LEAST_FIT) h.stage.lighten?.();
        setScale(next);
      }
    }
    if (more) frame.current = requestAnimationFrame(loop);
    else {
      last.current = 0;
      meter.current = { since: 0, frames: 0, slow: 0 };
    }
  }, []);

  const wake = useCallback(() => {
    if (frame.current === null && held.current) frame.current = requestAnimationFrame(loop);
  }, [loop]);
  useImperativeHandle(ref, () => ({ wake }), [wake]);
  useEffect(() => {
    // The drawing buffer follows a size change a moment later.
    wake();
    const a = setTimeout(wake, 60);
    const b = setTimeout(wake, 260);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [size, scale, ready, wake]);

  const release = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    held.current?.stage.dispose();
    held.current?.renderer.dispose();
    held.current = null;
    buffer.current = '';
    last.current = 0;
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; release(); };
  }, [release]);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    void (async () => {
      try {
        const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
          width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight,
        }) as HTMLCanvasElement;
        assertWebGL2(gl);
        const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, powerPreference: 'high-performance' }));
        renderer.setPixelRatio(1);
        const low = live.current.options.quality === 'low';
        const stage = await build(renderer, { reflections: !low, detail: low ? 0.6 : 1 });
        if (!alive.current) { stage.dispose(); renderer.dispose(); return; }
        if (live.current.lively) {
          const s = live.current.size;
          const b = bufferOf(gl, s, live.current.scale);
          renderer.setSize(b.w, b.h, false);
          stage.camera.aspect = b.w / Math.max(1, b.h);
          stage.camera.updateProjectionMatrix();
          stage.update(1 / 60);
          const draw = () => { renderer.render(stage.scene, stage.camera); gl.endFrameEXP(); };
          showingAll(stage.scene, draw);
          const ms = live.current.options.quality === 'auto' ? pictureCost(gl, draw) : null;
          const share = ms === null ? 1 : fitScale(ms);
          if (share <= LEAST_FIT) stage.lighten?.();
          if (share < 1) setScale((v) => Math.max(0.5, Math.round(v * share * 100) / 100));
        }
        held.current = { gl, renderer, stage };
        live.current.onReady?.(stage);
        setReady(true);
      } catch (e) {
        if (alive.current) setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [build]);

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
        <Button label={t('arcade.kit.retry3d')} compact onPress={() => { release(); setError(null); setReady(false); setAttempt((n) => n + 1); }} />
      </View>
    );
  }
  // A smaller drawing buffer, stretched to the full size: the view itself is laid out small and scaled up.
  const small = size ? surfaceOf(size, scale, 1) : null;
  const inner = size && small ? { position: 'absolute' as const, left: 0, top: 0, width: small.w, height: small.h, transformOrigin: 'top left' as const, transform: [{ scaleX: size.w / small.w }, { scaleY: size.h / small.h }] } : null;
  return (
    <GestureHandlerRootView style={styles.fill}>
    <GestureDetector gesture={gesture}>
      <View style={[styles.fill, styles.clip]} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} collapsable={false}>
        {inner ? <GLView key={attempt} style={inner} onContextCreate={onContextCreate} msaaSamples={Platform.OS !== 'ios' || options.quality === 'low' ? 0 : !lively ? 4 : options.quality === 'high' ? 2 : 0} /> : null}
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
