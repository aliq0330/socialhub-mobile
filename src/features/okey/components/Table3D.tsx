import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useT } from '@/core/i18n';
import { Text } from '@/shared/components';

import { loadTableAssets } from '../render3d/assets.ts';
import { introTime } from '../render3d/intro.ts';
import { createOkeyScene } from '../render3d/scene.ts';
import type { OkeyScene, SceneFrame, SceneHits, SceneModel } from '../render3d/scene.ts';
import { TABLE_ART } from './art.ts';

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
}

/** The 3D table picture (docs/OKEY-3D.md). Drawn only when something changes (no frame loop); all controls stay React Native. */
export function Table3D({ model, frame, onHits, onFailed, intro, onIntroStart, onIntroEnd }: Props) {
  const t = useT();
  const sceneRef = useRef<OkeyScene | null>(null);
  const glRef = useRef<ExpoWebGLRenderingContext | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const alive = useRef(true);
  const lastFrame = useRef<string>('');
  const [ready, setReady] = useState(false);
  const latest = useRef({ model, frame, onHits, onFailed, onIntroStart, onIntroEnd });
  latest.current = { model, frame, onHits, onFailed, onIntroStart, onIntroEnd };
  // the switch animation runs while this is true; the tiles and slots move, so no touch targets are reported meanwhile
  const animating = useRef(intro === true);

  const draw = useCallback(() => {
    const s = sceneRef.current;
    const gl = glRef.current;
    if (!s || !gl) return;
    const { model: m, frame: f, onHits: report } = latest.current;
    try {
      const key = JSON.stringify(f);
      if (key !== lastFrame.current) { s.setFrame(f); lastFrame.current = key; }
      s.update(m);
      s.render(gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.endFrameEXP();
      if (!animating.current) report(s.hits());
    } catch {
      latest.current.onFailed();
    }
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    draw();
    // the drawing buffer follows a size change a moment later: draw again then
    const h = setTimeout(draw, 80);
    return () => clearTimeout(h);
  }, [ready, model, frame, draw]);

  // the 2D -> 3D switch animation (render3d/intro.ts): one picture per screen frame for about two seconds, then back to drawing on change
  useEffect(() => {
    if (!ready || !animating.current) return undefined;
    latest.current.onIntroStart?.();
    const start = Date.now();
    let handle: number | null = null;
    const step = () => {
      const s = sceneRef.current;
      if (!s || !alive.current) return;
      const t = introTime(Date.now() - start);
      s.setIntro(t);
      if (t >= 1) {
        animating.current = false;
        handle = null;
        draw();
        latest.current.onIntroEnd?.();
        return;
      }
      draw();
      handle = requestAnimationFrame(step);
    };
    handle = requestAnimationFrame(step);
    return () => { if (handle !== null) cancelAnimationFrame(handle); };
  }, [ready, draw]);

  useEffect(() => () => {
    alive.current = false;
    sceneRef.current?.dispose();
    sceneRef.current = null;
    rendererRef.current?.dispose();
    rendererRef.current = null;
    glRef.current = null;
  }, []);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    void (async () => {
      try {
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
        rendererRef.current = renderer;
        renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
        const assets = await loadTableAssets();
        if (!alive.current) return;
        const scene = createOkeyScene(renderer, assets);
        if (animating.current) scene.setIntro(0);
        sceneRef.current = scene;
        glRef.current = gl;
        setReady(true);
      } catch {
        if (alive.current) latest.current.onFailed();
      }
    })();
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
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
