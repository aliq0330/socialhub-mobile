import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { SceneView, assertWebGL2, withWebGL2Context } from '@/core/gl';
import { screenQueueOf } from '@/core/gl/pictures';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Text } from '@/shared/components';
import { Joystick } from '@/shared/venue/Joystick';
import { PadButton } from '@/shared/venue/Pad';

import { engineFiles } from './files';
import { createTrial, type Row } from './meter';
import { createEngineScene, shareOfScreen, type EngineScene } from './scene';

const CROWD = 8;

/** The way the games are drawn today: the same scene as the web page's, by the app's own JavaScript through expo-gl. */
export function AppRun({ size, onRows }: { size: { width: number; height: number }; onRows: (rows: Row[]) => void }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<'loading' | 'ready' | { failed: string }>('loading');
  const [now, setNow] = useState({ fps: 0, longest: 0, work: 0 });
  const [count, setCount] = useState<number | null>(null);
  const input = useRef({ x: 0, y: 0, jump: false, look: 0, last: 0 });
  const live = useRef({ size, onRows, closed: false, frame: 0, count: CROWD, trial: null as ReturnType<typeof createTrial> | null, stop: null as (() => void) | null });
  live.current.size = size;
  live.current.onRows = onRows;
  useEffect(() => {
    const l = live.current;
    l.closed = false;
    return () => { l.closed = true; cancelAnimationFrame(l.frame); l.stop?.(); l.stop = null; };
  }, []);

  const start = useCallback((gl: ExpoWebGLRenderingContext) => {
    const l = live.current;
    void (async () => {
      let view: EngineScene | null = null;
      let renderer: THREE.WebGLRenderer | null = null;
      try {
        assertWebGL2(gl);
        const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
          width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, style: {}, addEventListener: () => {}, removeEventListener: () => {}, clientHeight: gl.drawingBufferHeight,
        }) as HTMLCanvasElement;
        const r = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance' }));
        renderer = r;
        r.setPixelRatio(1);
        r.debug.checkShaderErrors = __DEV__;
        const v = await createEngineScene(r, engineFiles);
        view = v;
        const stop = () => { v.dispose(); r.dispose(); };
        if (l.closed) { stop(); return; }
        l.stop = stop;
        const queue = screenQueueOf(gl);
        let [w, h, people, before] = [0, 0, 0, 0];
        let [since, n, sum, long] = [0, 0, 0, 0];
        const frame = (at: number) => {
          if (l.closed) return;
          l.frame = requestAnimationFrame(frame);
          const gap = before ? at - before : 0;
          before = at;
          const from = performance.now();
          try {
            if (w !== gl.drawingBufferWidth || h !== gl.drawingBufferHeight) {
              w = gl.drawingBufferWidth; h = gl.drawingBufferHeight;
              r.setSize(w, h, false);
              v.resize(w, h);
            }
            if (people !== l.count) { people = l.count; v.setCount(people); }
            const i = input.current;
            const waited = queue.wait();
            v.frame(Math.min(0.05, gap ? gap / 1000 : 1 / 60), l.trial ? null : i, i.look);
            i.look = 0; i.jump = false;
            gl.endFrameEXP();
            const work = performance.now() - from - waited;
            if (gap <= 0) return;
            l.trial?.frame(at, gap, work);
            n += 1; sum += work; long = Math.max(long, gap);
            since ||= at;
            if (at - since >= 1000) { setNow({ fps: (n * 1000) / (at - since), longest: long, work: sum / n }); n = sum = long = 0; since = at; }
          } catch (e) {
            cancelAnimationFrame(l.frame);
            setState({ failed: e instanceof Error ? e.message : String(e) });
          }
        };
        l.frame = requestAnimationFrame(frame);
        setState('ready');
      } catch (e) {
        view?.dispose();
        renderer?.dispose();
        if (!l.closed) setState({ failed: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, []);

  const measure = () => {
    const l = live.current;
    l.trial = createTrial((c) => { l.count = c; setCount(c); }, (rows) => { l.trial = null; l.count = CROWD; setCount(null); l.onRows(rows); });
  };
  const pan = usePanGesture({
    runOnJS: true,
    onActivate: (e) => { input.current.last = e.translationX; },
    onUpdate: (e) => { input.current.look -= (e.translationX - input.current.last) * 0.006; input.current.last = e.translationX; },
  });

  const dpr = PixelRatio.get();
  const share = shareOfScreen(size.width, size.height, dpr) / dpr;
  const [w, h] = [Math.round(size.width * share), Math.round(size.height * share)];
  const one = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
  return (
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={pan}>
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} collapsable={false}>
          <SceneView key={`${w}x${h}`} msaaSamples={0} onContextCreate={start} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, transformOrigin: 'top left', transform: [{ scaleX: size.width / w }, { scaleY: size.height / h }] }} />
        </View>
      </GestureDetector>
      <View pointerEvents="none" style={{ position: 'absolute', left: insets.left + 12, top: insets.top + 62, backgroundColor: colors.hud, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
        <Text variant="caption" style={{ color: colors.onHud }}>
          {state === 'loading' ? t('moderation.admin.engines.loading') : state !== 'ready' ? `${t('moderation.admin.engines.failed')}\n${state.failed}`
            : `${count === null ? t('moderation.admin.engines.app') : t('moderation.admin.engines.now', { count })}\n${one(now.fps)} ${t('moderation.admin.engines.fps')}\n${t('moderation.admin.engines.longest')}: ${one(now.longest)}\n${t('moderation.admin.engines.work')}: ${one(now.work)}`}
        </Text>
      </View>
      {state === 'ready' && count === null ? (
        <>
          <View style={{ position: 'absolute', right: insets.right + 12, top: insets.top + 8 }}><Button label={t('moderation.admin.engines.measure')} compact onPress={measure} /></View>
          <View style={{ position: 'absolute', left: insets.left + 16, bottom: insets.bottom + 20 }}><Joystick onChange={(x, y) => { input.current.x = x; input.current.y = y; }} /></View>
          <View style={{ position: 'absolute', right: insets.right + 26, bottom: insets.bottom + 44 }}><PadButton icon="arrow-up" label={t('moderation.admin.engines.jump')} onPress={() => { input.current.jump = true; }} /></View>
        </>
      ) : null}
    </GestureHandlerRootView>
  );
}
