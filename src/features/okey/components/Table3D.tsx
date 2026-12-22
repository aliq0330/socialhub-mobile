import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import * as THREE from 'three';

import { assertWebGL2, withWebGL2Context } from '@/core/gl';
import { useT } from '@/core/i18n';
import { Text } from '@/shared/components';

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
  const lastFrame = useRef<string>('');
  const [ready, setReady] = useState(false);
  const latest = useRef({ model, frame, onHits, onFailed, onIntroStart, onIntroEnd });
  latest.current = { model, frame, onHits, onFailed, onIntroStart, onIntroEnd };
  // the switch animation runs while this is true; the tiles and slots move, so no touch targets are reported meanwhile
  const animating = useRef(intro === true);

  const reduce = useReducedMotion();
  const reduceRef = useRef(reduce);
  useEffect(() => { reduceRef.current = reduce; }, [reduce]);
  const loop = useRef<number | null>(null);
  const introStart = useRef<number | null>(null);

  /** One picture: the switch animation's next step, moving tiles and the camera where they are now. Touch targets once all is still. */
  const paint = useCallback((fresh: boolean): boolean => {
    const s = sceneRef.current;
    const gl = glRef.current;
    if (!s || !gl) return false;
    const { model: m, frame: f, onHits: report } = latest.current;
    try {
      const key = JSON.stringify(f);
      if (key !== lastFrame.current) { s.setFrame(f); lastFrame.current = key; }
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
      s.render(gl.drawingBufferWidth, gl.drawingBufferHeight);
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
    const step = () => {
      loop.current = null;
      if (!alive.current) return;
      if (paint(false)) loop.current = requestAnimationFrame(step);
    };
    loop.current = requestAnimationFrame(step);
  }, [paint]);

  const draw = useCallback(() => { if (paint(true)) kick(); }, [paint, kick]);

  useEffect(() => {
    if (!ready) return undefined;
    draw();
    // the drawing buffer follows a size change a moment later: draw again then
    const h = setTimeout(draw, 80);
    return () => clearTimeout(h);
  }, [ready, model, frame, draw]);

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
        const scene = createOkeyScene(renderer, assets, worn.current);
        if (animating.current) { scene.setIntro(0); scene.setMotion(false); }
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
