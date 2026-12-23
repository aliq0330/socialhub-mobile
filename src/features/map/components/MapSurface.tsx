import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useRotationGesture, useTapGesture } from 'react-native-gesture-handler';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { worldKit } from '@/features/world';
import { ProgressBar, Text } from '@/shared/components';
import { useSettingsStore } from '@/store/settingsStore';

import type { MapCamera } from '../engine/camera';
import { SignBoard, type MapFilter, type Sign } from '../engine/labels';
import { MapRenderer, type Ring } from '../rendering/mapRenderer';
import { SignLayer, type SignLayerHandle } from './SignLayer';

const { createAutoQuality, profileFor, surfaceSize } = worldKit;
/** Sea, clouds and cars alone are drawn this often; a moving camera as often as the quality allows. */
const AMBIENT_MS = 50;

export interface MapSurfaceProps {
  width: number;
  height: number;
  camera: MapCamera;
  signs: readonly Sign[];
  filter: MapFilter;
  selected: string | null;
  mark: Ring | null;
  people: Readonly<Record<string, number>>;
  islands: number;
  /** Signs stay below this line (the bar at the top lies above it). */
  top: number;
  paused: boolean;
  still: boolean;
  onTap(sign: Sign | null, ground: { x: number; z: number } | null): void;
  onReady?(): void;
  onFail(reason: string): void;
  /** Called with the renderer before every picture, for what else stands on the map; true = something has changed. */
  dress?(map: MapRenderer): boolean;
}

const createStyles = (t: Theme) => ({
  root: { flex: 1, overflow: 'hidden' as const, backgroundColor: t.colors.background },
  wait: { alignItems: 'center' as const, justifyContent: 'center' as const, gap: 16, padding: 32, backgroundColor: t.colors.background },
  bar: { width: '70%' as const, maxWidth: 260 },
});

/** The canvas shim every three.js view of the app uses on expo-gl. */
function canvasFor(gl: ExpoWebGLRenderingContext): HTMLCanvasElement {
  const real = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas;
  if (real && typeof real.getContext === 'function') return real;
  return { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight } as unknown as HTMLCanvasElement;
}

/** The map itself: drawing, touches and the signs over it. */
export function MapSurface(props: MapSurfaceProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const ref = useRef(props);
  ref.current = props;
  const setting = useSettingsStore((s) => s.graphicsQuality);
  const [level, setLevel] = useState(() => profileFor(setting, 'medium').level);
  const [done, setDone] = useState(0);
  const stop = useRef<(() => void) | null>(null);
  const layer = useRef<SignLayerHandle>(null);
  const board = useRef(new SignBoard());
  const map = useRef<MapRenderer | null>(null);
  const size = useRef<ReturnType<typeof surfaceSize> | null>(null);
  const touching = useRef(false);
  const quality = profileFor(setting, level);

  useEffect(() => setLevel(profileFor(setting, 'medium').level), [setting]);
  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );
  const { camera, width, height } = props;
  useEffect(() => camera.size(width, height), [camera, width, height]);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    stop.current?.();
    try {
      assertWebGL2(gl);
      const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas: canvasFor(gl), context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'low-power' }));
      renderer.setPixelRatio(1);
      const buffer = () => {
        const s = Platform.OS === 'web' ? null : size.current;
        return [s?.pixelW ?? gl.drawingBufferWidth, s?.pixelH ?? gl.drawingBufferHeight] as const;
      };
      let [w, h] = buffer();
      renderer.setSize(w, h, false);
      const profile = profileFor(useSettingsStore.getState().graphicsQuality, 'medium');
      const world = new MapRenderer(renderer, profile.level);
      map.current = world;
      const auto = createAutoQuality(profile.level, profile.level);
      let alive = true;
      let raf = 0;
      let last = 0;
      let drawnAt = 0;
      let shown = false;
      let bar = 0;
      let drawn = 0;
      let spent = 0;
      let since = 0;
      let fading = true;
      let seen: unknown[] = [];
      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        const p = ref.current;
        if (p.paused) {
          last = 0;
          return;
        }
        if (now - last < profile.frameMs - 2) return;
        const dt = last ? Math.min(0.1, (now - last) / 1000) : profile.frameMs / 1000;
        last = now;
        try {
          const building = world.work(shown ? 5 : 40);
          const part = world.progress();
          if (!world.ready) {
            if (part > bar + 0.04) {
              bar = part;
              setDone(part * 0.9);
            }
            return;
          }
          const t0 = performance.now();
          const [bw, bh] = buffer();
          const turned = bw !== w || bh !== h;
          if (turned) {
            w = bw;
            h = bh;
            renderer.setSize(w, h, false);
          }
          world.still = p.still;
          world.mark = p.mark;
          world.setIslands(p.islands);
          world.setPeople(p.people);
          const time = new Date();
          world.setHour(time.getHours() + time.getMinutes() / 60);
          const dressed = p.dress?.(world) ?? false;
          const moving = p.camera.step(dt) || touching.current;
          if (moving) world.wake();
          const ambient = world.animate(dt);
          const news = [p.signs, p.filter, p.selected, p.mark, p.people, p.top, p.width, p.height];
          const changed = turned || news.some((v, i) => v !== seen[i]);
          seen = news;
          if (!(moving || changed || dressed || fading || building || !shown || (ambient && now - drawnAt >= AMBIENT_MS))) return;
          drawnAt = now;
          world.render(p.camera, w, h);
          (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
          const placed = board.current.arrange(p.signs, p.camera, { filter: p.filter, selected: p.selected, dt, still: p.still, top: p.top });
          fading = placed.some((x) => x.alpha < 1);
          layer.current?.show(placed);
          drawn += 1;
          spent += performance.now() - t0;
          if (!shown) {
            shown = true;
            setDone(1);
            p.onReady?.();
          }
          if (now - since > 1000) {
            // the size of the picture follows the phone's speed while the camera moves
            if (since && moving && !building && useSettingsStore.getState().graphicsQuality === 'auto') {
              const next = auto.sample({ fps: (drawn * 1000) / (now - since), drawMs: spent / Math.max(1, drawn) });
              if (next) setLevel(next);
            }
            drawn = spent = 0;
            since = now;
          }
        } catch (e) {
          alive = false;
          cancelAnimationFrame(raf);
          p.onFail(e instanceof Error ? e.message : '');
        }
      };
      raf = requestAnimationFrame(loop);
      stop.current = () => {
        if (!alive && !raf) return;
        alive = false;
        cancelAnimationFrame(raf);
        raf = 0;
        map.current = null;
        world.dispose();
        renderer.dispose();
      };
    } catch (e) {
      ref.current.onFail(e instanceof Error ? e.message : '');
    }
  }, []);

  // --- touches
  const from = useRef({ x: 0, y: 0, pan: false, pinch: 1, mx: 0, my: 0, turn: null as number | null });
  const wake = () => map.current?.wake();
  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    minDistance: 6,
    onActivate: (e) => {
      wake();
      touching.current = true;
      from.current = { ...from.current, x: e.x, y: e.y, pan: true };
      camera.stop();
    },
    onUpdate: (e) => {
      const f = from.current;
      if (!f.pan) return;
      camera.drag(f.x, f.y, e.x, e.y);
      f.x = e.x;
      f.y = e.y;
    },
    onDeactivate: (e) => {
      if (from.current.pan) camera.release(e.velocityX, e.velocityY);
      from.current.pan = false;
      touching.current = false;
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onActivate: (e) => {
      wake();
      touching.current = true;
      from.current = { ...from.current, pan: false, pinch: 1, mx: e.focalX, my: e.focalY };
      camera.stop();
    },
    onUpdate: (e) => {
      const f = from.current;
      // two fingers move and zoom at the same time
      camera.drag(f.mx, f.my, e.focalX, e.focalY);
      if (e.scale > 0.01) camera.zoom(f.pinch / e.scale, e.focalX, e.focalY);
      f.pinch = e.scale;
      f.mx = e.focalX;
      f.my = e.focalY;
    },
    onDeactivate: () => {
      touching.current = false;
      camera.stop();
    },
  });
  // turning begins only when the two fingers have clearly turned: a pinch is never quite straight
  const turn = useRotationGesture({
    runOnJS: true,
    onActivate: () => void (from.current.turn = null),
    onUpdate: (e) => {
      const f = from.current;
      if (f.turn === null) {
        if (Math.abs(e.rotation) < 0.16) return;
        f.turn = e.rotation;
        wake();
      }
      camera.turn(e.rotation - f.turn, e.anchorX, e.anchorY);
      f.turn = e.rotation;
    },
    onDeactivate: () => void (from.current.turn = null),
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 8,
    onActivate: (e) => {
      wake();
      camera.stop();
      ref.current.onTap(board.current.at(e.x, e.y), camera.pick(e.x, e.y));
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, turn, tap);

  // a mouse wheel or a trackpad on the web
  const root = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = root.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      map.current?.wake();
      if (e.shiftKey) return camera.turn((e.deltaY || e.deltaX) * 0.003, e.clientX - r.left, e.clientY - r.top);
      camera.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [camera]);

  const s = surfaceSize(quality, width, height, PixelRatio.get());
  size.current = s;
  return (
    <GestureHandlerRootView style={styles.root}>
      <GestureDetector gesture={gesture}>
        <View ref={root} style={styles.root} accessible accessibilityRole="image" accessibilityLabel={t('map.surface.label')} collapsable={false}>
          <GLView
            msaaSamples={0}
            style={{ position: 'absolute', left: 0, top: 0, width: s.w, height: s.h, transform: [{ translateX: (width - s.w) / 2 }, { translateY: (height - s.h) / 2 }, { scaleX: width / s.w }, { scaleY: height / s.h }] }}
            onContextCreate={onContextCreate}
          />
          <SignLayer ref={layer} selected={props.selected} />
          {done < 1 ? (
            <View style={[StyleSheet.absoluteFill, styles.wait]} pointerEvents="none" accessibilityLiveRegion="polite">
              <Text variant="bodyStrong">{t('map.surface.loading')}</Text>
              <View style={styles.bar}>
                <ProgressBar value={done} />
              </View>
            </View>
          ) : null}
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
