import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { worldKit } from '@/features/world';
import { Button, ProgressBar, Text } from '@/shared/components';
import { useSettingsStore } from '@/store/settingsStore';

import type { HomeDoc, Id } from '../engine/types';
import type { Plan } from '../engine/plan';
import { pictureOf } from '../hooks/homePhoto';
import { HomeRenderer, type HomeView } from '../rendering/homeRenderer';
import { packAssets } from '../rendering/packAssets';

const { createAutoQuality, profileFor, surfaceSize } = worldKit;

export interface SurfaceProps {
  doc: HomeDoc;
  plans?: Plan[];
  view: HomeView;
  open?: ReadonlySet<Id>;
  marks?: ReadonlyMap<Id, number>;
  width: number;
  height: number;
  paused?: boolean;
  /** Called before every picture: moves the camera and whatever else lives in the scene. True = something moved. */
  onFrame(home: HomeRenderer, now: number, dt: number): boolean;
  /** `photo` takes the next picture as a file. */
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

/** The drawing surface of a home: editor, visits and pictures all draw through it. A still view costs nothing: nothing is drawn when nothing changed. */
function HomeSurfaceBase(props: SurfaceProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const ref = useRef(props);
  ref.current = props;
  const setting = useSettingsStore((s) => s.graphicsQuality);
  const [level, setLevel] = useState(() => profileFor(setting, 'medium').level);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(0);
  const stop = useRef<(() => void) | null>(null);
  const size = useRef<ReturnType<typeof surfaceSize> | null>(null);
  const quality = profileFor(setting, level);

  useEffect(() => setLevel(profileFor(setting, 'medium').level), [setting]);
  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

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
      const home = new HomeRenderer(renderer, profile.level, packAssets, w, h);
      const auto = createAutoQuality(profile.level, profile.level);
      let alive = true;
      let raf = 0;
      let last = 0;
      let shown = false;
      let drawn = 0;
      let spent = 0;
      let since = 0;
      let bar = 0;
      let ask: ((uri: Promise<string | null>) => void) | null = null;
      ref.current.onReady?.(home, () => new Promise((resolve) => (ask = resolve)));
      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        const p = ref.current;
        if (p.paused) {
          last = 0;
          return;
        }
        const frameMs = profileFor(profile.level, profile.level).frameMs;
        if (now - last < frameMs) return;
        const dt = last ? Math.min(0.1, (now - last) / 1000) : frameMs / 1000;
        last = now;
        try {
          const t0 = performance.now();
          const [bw, bh] = buffer();
          if (bw !== w || bh !== h) {
            w = bw;
            h = bh;
            renderer.setSize(w, h, false);
          }
          home.setDoc(p.doc, p.plans);
          home.setView(p.view);
          if (p.open) home.setOpen(p.open);
          if (p.marks) home.setMarks(p.marks);
          const moving = p.onFrame(home, now, dt);
          if (home.render({ now, dt, width: w, height: h, moving: moving || !!ask })) {
            // before the frame is handed over: afterwards a browser has forgotten it
            ask?.(pictureOf(gl));
            ask = null;
            (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
            drawn += 1;
            spent += performance.now() - t0;
          }
          if (!shown) {
            const part = home.progress();
            if (!home.busy() || part > 0.98) {
              shown = true;
              setDone(1);
            } else if (part > bar + 0.04) {
              bar = part;
              setDone(part);
            }
          }
          if (now - since > 1000) {
            // the size of the picture follows the phone's speed; the light and materials stay as chosen
            if (shown && moving && since && useSettingsStore.getState().graphicsQuality === 'auto') {
              const next = auto.sample({ fps: (drawn * 1000) / (now - since), drawMs: spent / Math.max(1, drawn) });
              if (next) setLevel(next);
            }
            drawn = spent = 0;
            since = now;
          }
        } catch (e) {
          alive = false;
          cancelAnimationFrame(raf);
          setFailure(e instanceof Error ? e.message : '');
        }
      };
      raf = requestAnimationFrame(loop);
      stop.current = () => {
        if (!alive && !raf) return;
        alive = false;
        cancelAnimationFrame(raf);
        raf = 0;
        ref.current.onGone?.();
        home.dispose();
        renderer.dispose();
      };
    } catch (e) {
      setFailure(e instanceof Error ? e.message : '');
    }
  }, []);

  if (failure !== null) {
    return (
      <View style={[styles.root, styles.wait, { width: props.width, height: props.height }]}>
        <Text variant="bodyStrong" style={styles.center}>
          {t('homes.surface.failed', { reason: failure.slice(0, 80) })}
        </Text>
        <Button
          label={t('common.shared.retry')}
          onPress={() => {
            stop.current?.();
            stop.current = null;
            setDone(0);
            setFailure(null);
            setAttempt((a) => a + 1);
          }}
        />
      </View>
    );
  }
  const s = surfaceSize(quality, props.width, props.height, PixelRatio.get());
  size.current = s;
  return (
    <View style={[styles.root, { width: props.width, height: props.height }]} accessibilityLabel={t('homes.surface.label')}>
      <GLView
        key={attempt}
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
