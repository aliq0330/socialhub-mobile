import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { SceneView, assertWebGL2, pictureAsked, withWebGL2Context } from '@/core/gl';
import { shareOf } from '@/core/gl/governor';
import { useGraphicsNow } from '@/core/gl/memory';
import { Pacer } from '@/core/gl/pacer';
import { surfaceFor } from '@/core/gl/surface';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, ProgressBar, Text } from '@/shared/components';
import { useSettingsStore, viewQuality } from '@/store/settingsStore';

import type { HomeDoc, Id } from '../engine/types';
import type { Plan } from '../engine/plan';
import { pictureOf } from '@/core/gl/snapshot';
import { HomeRenderer, type HomeView } from '../rendering/homeRenderer';
import { HOME_LEVELS, type HomeQuality } from '../rendering/levels';
import { packAssets } from '../rendering/packAssets';

/** Long work (walls, their light) in one picture, ms: behind the loading picture, while the home rests, and while something moves. */
const WORK = { loading: 34, resting: 9, moving: 4 };

export interface SurfaceProps {
  doc: HomeDoc;
  plans?: Plan[];
  /** Asked before every picture, in place of `doc`: what a finger is changing right now never passes through React. */
  source?(now: number): { doc: HomeDoc; plans?: Plan[]; live: boolean } | null;
  view: HomeView;
  open?: ReadonlySet<Id>;
  marks?: ReadonlyMap<Id, number>;
  width: number;
  height: number;
  paused?: boolean;
  /** Called before every picture: moves the camera and whatever else lives in the scene. True = something moved. */
  onFrame(home: HomeRenderer, now: number, dt: number): boolean;
  /** `photo` takes the next picture as a file. Called again when the picture begins anew at another level. */
  onReady?(home: HomeRenderer, photo: () => Promise<string | null>): void;
  onGone?(): void;
  children?: ReactNode;
}

const createStyles = (t: Theme) => ({
  root: { overflow: 'hidden' as const, backgroundColor: t.colors.background },
  surface: { position: 'absolute' as const, left: 0, top: 0 },
  wait: { alignItems: 'center' as const, justifyContent: 'center' as const, gap: 16, padding: 32, backgroundColor: t.colors.background },
  bar: { width: '70%' as const, maxWidth: 260 },
  center: { textAlign: 'center' as const },
});

/** The canvas shim every three.js view of the app uses on expo-gl. */
function canvasFor(gl: ExpoWebGLRenderingContext): HTMLCanvasElement {
  const real = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas;
  if (real && typeof real.getContext === 'function') return real;
  return { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight } as unknown as HTMLCanvasElement;
}

/**
 * The drawing surface of a home: editor, visits and pictures all draw through it. The level of detail is the one chosen in the settings, or the one this phone can
 * carry (`core/gl/pacer.ts`); while something moves the picture gives up pixels before it gives up its pace. A still view costs nothing: nothing is drawn.
 */
function HomeSurfaceBase(props: SurfaceProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const ref = useRef(props);
  ref.current = props;
  const setting = useSettingsStore((s) => viewQuality(s.graphicsQuality));
  const [level, setLevel] = useState<HomeQuality>(() => (setting === 'auto' ? (useGraphicsNow.getState().home ?? 'medium') : setting));
  const [failure, setFailure] = useState<string | null>(null);
  // another number = a new surface
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(0);
  const stop = useRef<(() => void) | null>(null);
  const size = useRef<ReturnType<typeof surfaceFor> | null>(null);
  const again = useRef(() => {});
  again.current = () => {
    stop.current?.();
    stop.current = null;
    setDone(0);
    setFailure(null);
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
      setFailure(e instanceof Error ? e.message : '');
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
      const home = new HomeRenderer(renderer, pacer.level, packAssets, w, h);
      let raf = 0;
      let asks: ((uri: Promise<string | null>) => void)[] = [];
      close = () => {
        cancelAnimationFrame(raf);
        pacer.close();
        ref.current.onGone?.();
        for (const a of asks) a(Promise.resolve(null));
        asks = [];
        home.dispose();
        renderer.dispose();
      };
      ref.current.onReady?.(home, () => new Promise((resolve) => asks.push(resolve)));
      let last = 0;
      let shown = false;
      let bar = 0;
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
          // fingers, camera and people first: what they change is in the same picture
          const moving = p.onFrame(home, now, dt);
          const s = p.source?.(now) ?? { doc: p.doc, plans: p.plans, live: false };
          home.setDoc(s.doc, s.plans, s.live);
          home.setView(p.view);
          if (p.open) home.setOpen(p.open);
          if (p.marks) home.setMarks(p.marks);
          const busy = moving || s.live;
          const { ease } = pacer.governor;
          const whole = asks.length > 0;
          const frame = {
            now, dt, width: w, height: h, moving: moving || whole,
            // what moves may be a little softer, what stands still is sharp, and so is a photograph
            share: whole ? 1 : busy ? shareOf(ease) : Math.min(1, shareOf(ease) + 0.2),
            spare: ease.work > 0 && !whole,
            work: shown ? (busy ? WORK.moving : WORK.resting) : WORK.loading,
          };
          if (!shown) {
            pacer.queue.wait();
            home.render({ ...frame, hidden: true });
            const part = home.progress();
            if (home.busy() && part <= 0.98) return progress(part * 0.92);
            // everything is there: every shader now, not under a finger, and how quick this phone is
            const once = () => {
              home.touch();
              home.render({ ...frame, moving: true });
            };
            home.warm(once);
            if (pacer.measure(once) === 'lower') return again.current();
            (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
            shown = true;
            pacer.ready();
            progress(1);
            return;
          }
          if (pictureAsked()) home.touch();
          const waited = pacer.queue.wait();
          if (!home.render(frame)) return;
          // before the frame is handed over: afterwards a browser has forgotten it
          if (whole) {
            const picture = pictureOf(gl);
            for (const a of asks) a(picture);
            asks = [];
          }
          (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
          if (pacer.frame(now, performance.now() - t0 - waited, waited, busy && !turned && !whole) === 'lower') again.current();
        } catch (e) {
          fail(e);
        }
      };
      raf = requestAnimationFrame(loop);
    };
    try {
      assertWebGL2(gl);
      Pacer.open(gl, 'home', viewQuality(useSettingsStore.getState().graphicsQuality), 'medium').then(begin).catch((e: unknown) => {
        if (alive) fail(e);
      });
    } catch (e) {
      fail(e);
    }
  }, []);

  if (failure !== null) {
    return (
      <View style={[styles.root, styles.wait, { width: props.width, height: props.height }]}>
        <Text variant="bodyStrong" style={styles.center}>
          {t('homes.surface.failed', { reason: failure.slice(0, 80) })}
        </Text>
        <Button label={t('common.shared.retry')} onPress={() => again.current()} />
      </View>
    );
  }
  const s = surfaceFor(props.width, props.height, HOME_LEVELS[level].pixels, PixelRatio.get());
  size.current = s;
  return (
    <View style={[styles.root, { width: props.width, height: props.height }]} accessibilityLabel={t('homes.surface.label')}>
      <SceneView
        key={run}
        msaaSamples={0}
        style={[styles.surface, { width: s.w, height: s.h, transform: [{ translateX: (props.width - s.w) / 2 }, { translateY: (props.height - s.h) / 2 }, { scaleX: props.width / s.w }, { scaleY: props.height / s.h }] }]}
        onContextCreate={onContextCreate}
      />
      {done < 1 ? (
        <View style={[StyleSheet.absoluteFill, styles.wait]} pointerEvents="none" accessibilityLiveRegion="polite">
          <Text variant="bodyStrong">{t('homes.surface.loading')}</Text>
          <View style={styles.bar}>
            <ProgressBar value={done} />
          </View>
        </View>
      ) : (
        props.children
      )}
    </View>
  );
}

export const HomeSurface = memo(HomeSurfaceBase);
