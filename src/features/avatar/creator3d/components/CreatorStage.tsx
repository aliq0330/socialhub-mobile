import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ComponentRef } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import * as THREE from 'three';

import { SceneView, assertWebGL2, withWebGL2Context } from '@/core/gl';

import { approach } from '../engine/camera';
import { PART_TURN, REST_PITCH, STUDIO_FOV, clampPitch, clampZoom, shortestTurn, studioCamera, studioShot, type StudioFrame, type StudioLayout } from '../engine/studioShot';
import type { AvatarCreatorConfig } from '../engine/types';
import { createRigFor, rigKeyOf, type AvatarRig } from '../runtime/avatarRig';
import { reportStage } from '../runtime/stage';
import { addStudio, setUpStudioRenderer } from '../runtime/studioScene';

export type StageStatus = 'loading' | 'ready' | 'error';

export interface CreatorStageHandle {
  /** Turns the character to this side (degrees), the short way round. */
  turnTo(degrees: number): void;
  turnBy(degrees: number): void;
}

interface Props {
  config: AvatarCreatorConfig;
  clip: string;
  frame: StudioFrame;
  layout: StudioLayout;
  width: number;
  /** The part of the screen, from the top, where a finger turns the character. */
  touchHeight: number;
  onStatus: (status: StageStatus, error: string | null) => void;
  /** How the garment just chosen is coming along while the character already stands there (docs/ONLINE-FILES.md). */
  onFetch: (state: FetchState) => void;
  /** The turn on screen, in whole degrees, whenever it changes. */
  onTurn: (degrees: number) => void;
}

/** `busy`: a garment is on its way longer than a blink; `failed`: it did not come, a plain one stands in and it is tried again by itself. */
export type FetchState = 'none' | 'busy' | 'failed';
const BUSY_AFTER_MS = 250;
const AGAIN_AFTER_MS = 8000;

const DEGREES_PER_PX = 0.55;
const TILT_PER_PX = 0.003;
const RAD = Math.PI / 180;
/** Seconds into a clip shown when the phone asks for less motion: the character stands still. */
const STILL_AT = 1.1;
/** A 3× phone draws the scene at 2× and scales it up: under half the pixels, and the size the design was drawn at. */
const VIEW_SCALE = Platform.OS === 'web' ? 1 : Math.min(1, 2 / PixelRatio.get());

/**
 * The creator's character on the whole screen, see-through (the screen draws the light and the big name behind it). The camera
 * glides between the shots of `studioShot.ts`. One finger turns and tilts, two fingers zoom.
 */
export const CreatorStage = forwardRef<CreatorStageHandle, Props>(function CreatorStage(props, ref) {
  const { layout, width, touchHeight } = props;
  const calm = useReducedMotion();
  const want = useRef({ ...props, calm });
  want.current = { ...props, calm };
  const turn = useRef<{ yaw: number; pitch: number; zoom: number }>({ yaw: PART_TURN.body, pitch: REST_PITCH, zoom: 1 });
  const stop = useRef<(() => void) | null>(null);
  const [shown, setShown] = useState(false);

  useImperativeHandle(ref, () => ({
    turnTo: (degrees) => {
      turn.current.yaw += shortestTurn(turn.current.yaw, degrees);
    },
    turnBy: (degrees) => {
      turn.current.yaw += degrees;
    },
  }));

  // a new shot starts straight and at its own distance
  useEffect(() => {
    turn.current.zoom = 1;
    turn.current.pitch = props.frame === 'face' ? 0 : REST_PITCH;
  }, [props.frame]);

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  /** While two fingers pinch the drag waits; its first step after that is skipped (the centre of the fingers jumped). */
  const fingers = useRef({ pinching: false, skip: false });
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onUpdate: (e) => {
      const f = fingers.current;
      if (f.pinching) return;
      if (f.skip) {
        f.skip = false;
        return;
      }
      turn.current.yaw += e.changeX * DEGREES_PER_PX;
      turn.current.pitch = clampPitch(turn.current.pitch + e.changeY * TILT_PER_PX);
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => {
      fingers.current.pinching = true;
    },
    onUpdate: (e) => {
      turn.current.zoom = clampZoom(turn.current.zoom / Math.max(0.1, e.scaleChange));
    },
    onFinalize: () => {
      fingers.current.pinching = false;
      fingers.current.skip = true;
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const touch = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = touch.current as unknown as HTMLElement | null;
    const wheel = (e: WheelEvent) => {
      turn.current.zoom = clampZoom(turn.current.zoom * (e.deltaY > 0 ? 1.06 : 0.94));
    };
    el?.addEventListener?.('wheel', wheel, { passive: true });
    return () => el?.removeEventListener?.('wheel', wheel);
  }, []);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    reportStage('gl:context');
    let alive = true;
    const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
      style: {},
      addEventListener: () => {},
      removeEventListener: () => {},
      clientHeight: gl.drawingBufferHeight,
    }) as HTMLCanvasElement;
    const fail = (e: unknown) => want.current.onStatus('error', e instanceof Error ? e.message : String(e));
    let renderer: THREE.WebGLRenderer;
    try {
      // Android phones whose driver only gives OpenGL ES 2 (WebGL 1) land here: three.js would throw and close the app.
      assertWebGL2(gl);
      renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    } catch (e) {
      fail(e);
      return;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
    setUpStudioRenderer(renderer);
    const scene = new THREE.Scene();
    const studio = addStudio(scene);
    const camera = new THREE.PerspectiveCamera(STUDIO_FOV, 1, 0.1, 30);

    let rig: AvatarRig | null = null;
    /** What was last asked for: a look that could not be loaded is not asked for again on every frame. */
    let asked = '';
    let loading = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    let playing = '';
    let shot: readonly number[] | null = null;
    let { yaw, pitch, zoom } = turn.current;
    let lastDegrees = NaN;
    let last = 0;
    let raf = 0;

    const load = async (config: AvatarCreatorConfig) => {
      loading = true;
      asked = rigKeyOf(config);
      clearTimeout(again);
      const slow = rig ? setTimeout(() => alive && want.current.onFetch('busy'), BUSY_AFTER_MS) : undefined;
      try {
        const next = await createRigFor(config);
        if (!alive) {
          next.dispose();
          return;
        }
        rig?.dispose();
        rig = next;
        playing = '';
        scene.add(rig.root);
        want.current.onStatus('ready', null);
        setShown(true);
        clearTimeout(slow);
        want.current.onFetch(next.incomplete ? 'failed' : 'none');
        if (next.incomplete) again = setTimeout(() => (asked = ''), AGAIN_AFTER_MS);
      } catch (e) {
        // the character that is already there stays
        if (alive && !rig) fail(e);
        else if (alive) want.current.onFetch('failed');
      } finally {
        clearTimeout(slow);
        loading = false;
      }
    };

    const render = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(render);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
      last = now;
      const w = want.current;
      if (!loading && asked !== rigKeyOf(w.config)) void load(w.config);
      if (!rig) return;
      if (w.clip !== playing) {
        rig.play(w.clip);
        if (w.calm || !playing) rig.update(w.calm ? STILL_AT : 0.01, now / 1000);
        playing = w.clip;
      }
      rig.applyLook(w.config);
      if (!w.calm) rig.update(dt, now / 1000);

      const aim = studioShot(w.frame, rig.height(), rig.eyeHeight(), w.layout);
      const from = shot;
      shot = from && !w.calm ? aim.map((v, i) => approach(from[i]!, v, dt, 6)) : aim;
      const t = turn.current;
      yaw = w.calm ? t.yaw : approach(yaw, t.yaw, dt, 12);
      pitch = w.calm ? t.pitch : approach(pitch, t.pitch, dt, 10);
      zoom = w.calm ? t.zoom : approach(zoom, t.zoom, dt, 10);
      const c = studioCamera(shot as unknown as typeof aim, w.layout.height, { yaw: yaw * RAD, pitch, zoom });
      camera.aspect = gl.drawingBufferWidth / Math.max(1, gl.drawingBufferHeight);
      camera.position.set(...c.position);
      camera.lookAt(0, c.targetY, 0);
      camera.updateProjectionMatrix();
      studio.lamps.rotation.y = yaw * RAD;
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.render(scene, camera);
      gl.endFrameEXP();
      const degrees = Math.round(yaw);
      if (degrees !== lastDegrees) {
        lastDegrees = degrees;
        w.onTurn(degrees);
      }
    };
    raf = requestAnimationFrame(render);

    stop.current = () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(again);
      rig?.dispose();
      rig = null;
      studio.dispose();
      renderer.dispose();
    };
  }, []);

  const glSize = { width: width * VIEW_SCALE, height: layout.height * VIEW_SCALE, transform: [{ scale: 1 / VIEW_SCALE }], transformOrigin: 'top left' };
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown ? 1 : 0, transitionProperty: 'opacity', transitionDuration: calm ? 0 : 350 }]}>
        <SceneView style={glSize} onContextCreate={onContextCreate} msaaSamples={4} />
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <View ref={touch} collapsable={false} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: touchHeight }} />
      </GestureDetector>
    </>
  );
});
