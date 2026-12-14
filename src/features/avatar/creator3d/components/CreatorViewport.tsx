import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import * as THREE from 'three';

import { DEFAULT_ORBIT, VIEW_YAW, approach, clampOrbit, framing, orbitPosition, type OrbitState, type ViewName } from '../engine/camera';
import type { CameraFocus } from '../engine/sliders';
import type { AvatarCreatorConfig } from '../engine/types';
import type { AvatarRig, CreatorStats } from '../runtime/avatarRig';
import { createRigFor, rigKeyOf } from '../runtime/rigFactory';
import { reportStage } from '../runtime/stage';
import { assertWebGL2, withWebGL2Context } from '@/core/gl';

export type ViewportStatus = 'loading' | 'ready' | 'error';

export interface CreatorViewportHandle {
  showView(view: ViewName): void;
  zoomBy(factor: number): void;
  orbit(): OrbitState;
  setOrbit(orbit: OrbitState): void;
}

interface Props {
  config: AvatarCreatorConfig;
  focus: CameraFocus;
  /** Clip to play (a name inside anims.glb). */
  clip: string;
  /** Background colour of the 3D scene, from the theme. */
  background: string;
  onStatus: (status: ViewportStatus, stats: CreatorStats | null, error: string | null) => void;
  /**
   * `orbit` (creator): drag turns and tilts, pinch zooms, every touch is taken. `turn` (profile): only a clearly sideways drag
   * turns the character, so the page around it still scrolls up and down.
   */
  gesture?: 'orbit' | 'turn';
}

const FOV = 30;
/** Full-body shots frame a fixed 2.05 m (or the character, if taller), so a height change is visible on screen. */
const FULL_FRAME_M = 2.05;

/** Distance between two touches (pinch). */
function spread(e: GestureResponderEvent): number | null {
  const t = e.nativeEvent.touches;
  if (t.length < 2) return null;
  const a = t[0]!;
  const b = t[1]!;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/**
 * The 3D stage of the creator: GLView + three.js renderer + the avatar rig. Drag turns the character (and tilts the camera),
 * pinch zooms; the camera frames the face, upper body or the whole body depending on what is being edited.
 */
export const CreatorViewport = forwardRef<CreatorViewportHandle, Props>(function CreatorViewport({ config, focus, clip, background, onStatus, gesture = 'orbit' }, ref) {
  const want = useRef({ config, focus, clip, background, onStatus });
  want.current = { config, focus, clip, background, onStatus };
  const orbit = useRef<OrbitState>({ ...DEFAULT_ORBIT });
  const stop = useRef<(() => void) | null>(null);

  useImperativeHandle(ref, () => ({
    showView: (view) => {
      orbit.current = clampOrbit({ ...orbit.current, yaw: VIEW_YAW[view], pitch: DEFAULT_ORBIT.pitch });
    },
    zoomBy: (factor) => {
      orbit.current = clampOrbit({ ...orbit.current, zoom: orbit.current.zoom * factor });
    },
    orbit: () => ({ ...orbit.current }),
    setOrbit: (o) => {
      orbit.current = clampOrbit(o);
    },
  }));

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  const pan = useMemo(() => {
    if (gesture === 'turn') {
      let startYaw = 0;
      return PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          startYaw = orbit.current.yaw;
        },
        onPanResponderMove: (_e, g) => {
          orbit.current = clampOrbit({ ...orbit.current, yaw: startYaw + g.dx * 0.012 });
        },
      });
    }
    let start = { ...DEFAULT_ORBIT };
    let pinch: number | null = null;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        start = { ...orbit.current };
        pinch = spread(e);
      },
      onPanResponderMove: (e, g) => {
        const s = spread(e);
        if (s !== null) {
          if (pinch === null) {
            pinch = s;
            start = { ...orbit.current };
          }
          orbit.current = clampOrbit({ ...orbit.current, zoom: (start.zoom * pinch) / Math.max(10, s) });
          return;
        }
        if (pinch !== null) {
          // second finger lifted: continue as a drag from here
          pinch = null;
          start = { ...orbit.current, yaw: orbit.current.yaw - g.dx * 0.012, pitch: orbit.current.pitch - g.dy * 0.004 };
        }
        orbit.current = clampOrbit({ yaw: start.yaw + g.dx * 0.012, pitch: start.pitch + g.dy * 0.004, zoom: orbit.current.zoom });
      },
    });
  }, [gesture]);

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
    let renderer: THREE.WebGLRenderer;
    try {
      // Android phones whose driver only gives OpenGL ES 2 (WebGL 1) land here: three.js would throw and close the app.
      assertWebGL2(gl);
      renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, powerPreference: 'high-performance' }));
    } catch (e) {
      want.current.onStatus('error', null, e instanceof Error ? e.message : String(e));
      return;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    let bg = want.current.background;
    scene.background = new THREE.Color(bg);
    // studio light: soft sky/ground fill, warm key, cool rim
    scene.add(new THREE.HemisphereLight('#ffffff', '#5a5f6e', 1.15));
    const key = new THREE.DirectionalLight('#fff4e8', 1.9);
    key.position.set(1.6, 2.6, 2.4);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#dfe8ff', 1.1);
    rim.position.set(-2, 2.2, -2.2);
    scene.add(rim);
    const fill = new THREE.DirectionalLight('#ffffff', 0.45);
    fill.position.set(-2, 1.2, 2);
    scene.add(fill);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), new THREE.MeshStandardMaterial({ color: '#8b93a3', roughness: 0.9, transparent: true, opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const camera = new THREE.PerspectiveCamera(FOV, gl.drawingBufferWidth / Math.max(1, gl.drawingBufferHeight), 0.1, 20);

    let rig: AvatarRig | null = null;
    let rigKey: string | null = null;
    let loading = false;
    let applying = false;
    let applied: AvatarCreatorConfig | null = null;
    let playing = '';
    let shownHeight = 1.7;
    let camY = 1;
    let camD = 3;
    let yaw = orbit.current.yaw;
    let pitch = orbit.current.pitch;
    let zoom = orbit.current.zoom;
    let last = 0;
    let raf = 0;
    let first = true;

    const loadRig = async (config: AvatarCreatorConfig) => {
      loading = true;
      want.current.onStatus('loading', null, null);
      try {
        const next = await createRigFor(config);
        if (!alive) {
          next.dispose();
          return;
        }
        next.root.visible = false; // shown once the look is on it, never as a bare body
        rig?.dispose();
        rig = next;
        rigKey = rigKeyOf(config);
        applied = null;
        playing = '';
        scene.add(rig.root);
      } catch (e) {
        want.current.onStatus('error', null, e instanceof Error ? e.message : String(e));
      } finally {
        loading = false;
      }
    };

    const sync = async () => {
      const w = want.current;
      // Never apply a look to the other sex's rig, and never while the rig is being swapped: a sex change used to mark the new
      // look as applied on the old rig, leaving the new one bare (no textures, no items).
      if (!rig || loading || applying || applied === w.config || rigKey !== rigKeyOf(w.config)) return;
      applying = true;
      const target = w.config;
      const r = rig;
      try {
        await r.apply(target);
        if (r !== rig) return;
        applied = target;
        r.root.visible = true;
        if (first) {
          first = false;
          shownHeight = r.height();
        }
        w.onStatus('ready', r.stats(), null);
      } catch (e) {
        if (r !== rig) return;
        r.root.visible = true;
        w.onStatus('error', null, e instanceof Error ? e.message : String(e));
        applied = target;
      } finally {
        applying = false;
      }
    };

    const render = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(render);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
      last = now;
      const w = want.current;
      if (w.background !== bg) {
        bg = w.background;
        scene.background = new THREE.Color(bg);
      }
      if (!loading && !applying && rigKey !== rigKeyOf(w.config)) void loadRig(w.config);
      void sync();
      if (rig) {
        if (w.clip !== playing) {
          rig.play(w.clip);
          playing = w.clip;
        }
        rig.update(dt, now / 1000);
        shownHeight = approach(shownHeight, rig.height(), dt, 6);
      }
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      camera.aspect = width / Math.max(1, height);
      const fr = framing(w.focus, w.focus === 'full' ? Math.max(FULL_FRAME_M, shownHeight) : shownHeight, FOV, camera.aspect, !!w.config.stylized);
      camY = approach(camY, fr.targetY, dt, 5);
      camD = approach(camD, fr.distance, dt, 5);
      const o = orbit.current;
      // shortest way round for the yaw
      let dy = o.yaw - yaw;
      dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      yaw += dy * (1 - Math.exp(-10 * dt));
      pitch = approach(pitch, o.pitch, dt, 10);
      zoom = approach(zoom, o.zoom, dt, 10);
      const [x, y, z] = orbitPosition({ yaw, pitch, zoom }, camY, camD);
      camera.position.set(x, Math.max(0.05, y), z);
      camera.lookAt(0, camY, 0);
      camera.updateProjectionMatrix();
      renderer.setViewport(0, 0, width, height);
      renderer.render(scene, camera);
      gl.endFrameEXP();
    };
    raf = requestAnimationFrame(render);

    stop.current = () => {
      alive = false;
      cancelAnimationFrame(raf);
      rig?.dispose();
      rig = null;
      renderer.dispose();
    };
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} msaaSamples={4} />
    </View>
  );
});
