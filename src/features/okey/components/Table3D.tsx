import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useT } from '@/core/i18n';
import { Text } from '@/shared/components';

import { loadTableAssets } from '../render3d/assets.ts';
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
}

/** The 3D table picture (docs/OKEY-3D.md). Drawn only when something changes (no frame loop); all controls stay React Native. */
export function Table3D({ model, frame, onHits, onFailed }: Props) {
  const t = useT();
  const sceneRef = useRef<OkeyScene | null>(null);
  const glRef = useRef<ExpoWebGLRenderingContext | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const alive = useRef(true);
  const lastFrame = useRef<string>('');
  const [ready, setReady] = useState(false);
  const latest = useRef({ model, frame, onHits, onFailed });
  latest.current = { model, frame, onHits, onFailed };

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
      report(s.hits());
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
        sceneRef.current = createOkeyScene(renderer, assets);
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
