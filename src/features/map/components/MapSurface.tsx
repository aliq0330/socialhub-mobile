import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useRotationGesture, useTapGesture } from 'react-native-gesture-handler';
import * as THREE from 'three';

import { SceneView, assertWebGL2, pictureAsked, withWebGL2Context } from '@/core/gl';
import { shareOf } from '@/core/gl/governor';
import { useGraphicsNow } from '@/core/gl/memory';
import { Pacer } from '@/core/gl/pacer';
import { surfaceFor } from '@/core/gl/surface';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ProgressBar, Text } from '@/shared/components';
import { useSettingsStore, viewQuality } from '@/store/settingsStore';

import type { MapCamera } from '../engine/camera';
import { SignBoard, type MapFilter, type Sign } from '../engine/labels';
import { MAP_LEVELS, type MapQuality } from '../engine/levels';
import { MapRenderer, type Ring } from '../rendering/mapRenderer';
import { SignLayer, type SignLayerHandle } from './SignLayer';

/** So long (ms) the houses may still be built behind the loading picture once the ground is there. */
const HOUSES_MS = 1600;
/** Building goes on in these slices (ms): behind the loading picture, while the map rests, and while a finger moves it. */
const SLICE = { loading: 40, resting: 7, moving: 2.5 };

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
  const setting = useSettingsStore((s) => viewQuality(s.graphicsQuality));
  const [level, setLevel] = useState<MapQuality>(() => (setting === 'auto' ? (useGraphicsNow.getState().map ?? 'medium') : setting));
  // another number = a new surface: the level was changed in the settings, or turned out to be too much for this phone
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(0);
  const stop = useRef<(() => void) | null>(null);
  const layer = useRef<SignLayerHandle>(null);
  const board = useRef(new SignBoard());
  const map = useRef<MapRenderer | null>(null);
  const size = useRef<ReturnType<typeof surfaceFor> | null>(null);
  const touching = useRef(false);
  const again = useRef(() => {});
  again.current = () => {
    stop.current?.();
    stop.current = null;
    setDone(0);
    setRun((n) => n + 1);
  };
  const chosen = useRef(setting);
  useEffect(() => {
    if (chosen.current === setting) return;
    chosen.current = setting;
    again.current();
  }, [setting]);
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
    let alive = true;
    let close = () => {};
    stop.current = () => {
      if (!alive) return;
      alive = false;
      close();
    };
    const fail = (e: unknown) => {
      stop.current?.();
      ref.current.onFail(e instanceof Error ? e.message : '');
    };
    const begin = (pacer: Pacer) => {
      if (!alive) return;
      const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas: canvasFor(gl), context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'low-power' }));
      renderer.setPixelRatio(1);
      setLevel(pacer.level);
      const buffer = () => {
        const s = Platform.OS === 'web' ? null : size.current;
        return [s?.pixelW ?? gl.drawingBufferWidth, s?.pixelH ?? gl.drawingBufferHeight] as const;
      };
      let [w, h] = buffer();
      renderer.setSize(w, h, false);
      const can = MAP_LEVELS[pacer.level];
      const world = new MapRenderer(renderer, pacer.level);
      map.current = world;
      let raf = 0;
      close = () => {
        cancelAnimationFrame(raf);
        pacer.close();
        map.current = null;
        world.dispose();
        renderer.dispose();
      };
      let last = 0;
      let drawnAt = 0;
      let ready = 0;
      let shown = false;
      let bar = 0;
      let fading = true;
      let moved = true;
      const seen: unknown[] = [];
      const progress = (part: number) => {
        if (part < 1 && part <= bar + 0.04) return;
        bar = part;
        setDone(part);
      };
      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        const p = ref.current;
        if (p.paused) {
          last = 0;
          return;
        }
        try {
          if (!shown) {
            // behind the loading picture: the ground, the first houses, then every shader, and how quick this phone is
            const left = world.work(SLICE.loading);
            if (world.ready && !ready) ready = now;
            progress(world.ready ? 0.9 : world.progress() * 0.85);
            if (!ready || (left && now - ready < HOUSES_MS)) return;
          }
          if (shown && !pacer.governor.due(now)) return;
          const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
          last = now;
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
          const building = world.busy && world.work(moving ? SLICE.moving : SLICE.resting);
          if (moving) world.wake();
          const ambient = world.animate(dt);
          let changed = turned || dressed || !shown;
          [p.signs, p.filter, p.selected, p.mark, p.people, p.top, p.width, p.height].forEach((v, i) => {
            if (seen[i] === v) return;
            seen[i] = v;
            changed = true;
          });
          // one more picture after the last movement: sharp again, with its shadows where they belong
          const settle = moved && !moving;
          if (!(moving || changed || pictureAsked() || fading || building || settle || world.unsettled || (ambient && now - drawnAt >= world.beat - 4))) return;
          moved = moving;
          drawnAt = now;
          const { ease } = pacer.governor;
          // what moves may be a little softer, what stands still is sharp
          world.share = moving ? shareOf(ease) : Math.min(1, shareOf(ease) + 0.2);
          world.spare = ease.work > 0;
          if (!shown) {
            world.render(p.camera, w, h);
            if (pacer.measure(() => world.render(p.camera, w, h)) === 'lower') return again.current();
          }
          const waited = pacer.queue.wait();
          world.render(p.camera, w, h);
          (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
          if (moving || changed || fading) {
            const placed = board.current.arrange(p.signs, p.camera, { filter: p.filter, selected: p.selected, dt, still: p.still, top: p.top, most: Math.round(can.signs * (world.spare ? 0.75 : 1)) });
            fading = placed.some((x) => x.alpha < 1);
            layer.current?.show(placed);
          }
          if (!shown) {
            shown = true;
            pacer.ready();
            progress(1);
            p.onReady?.();
            return;
          }
          if (pacer.frame(now, performance.now() - t0 - waited, waited, moving && !turned) === 'lower') again.current();
        } catch (e) {
          fail(e);
        }
      };
      raf = requestAnimationFrame(loop);
    };
    try {
      assertWebGL2(gl);
      Pacer.open(gl, 'map', viewQuality(useSettingsStore.getState().graphicsQuality), 'high').then(begin).catch((e: unknown) => {
        if (alive) fail(e);
      });
    } catch (e) {
      fail(e);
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

  const s = surfaceFor(width, height, MAP_LEVELS[level].pixels, PixelRatio.get());
  size.current = s;
  return (
    <GestureHandlerRootView style={styles.root}>
      <GestureDetector gesture={gesture}>
        <View ref={root} style={styles.root} accessible accessibilityRole="image" accessibilityLabel={t('map.surface.label')} collapsable={false}>
          <SceneView
            key={run}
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
