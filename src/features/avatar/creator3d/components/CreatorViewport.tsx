import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { DEFAULT_ORBIT, approach, clampOrbit, framing, orbitPosition, type OrbitState } from '../engine/camera';
import { PAIR_BELOW_EYES_M, PAIR_FRAME_M, clipAt, type Stand } from '../../pair/engine/pair';
import type { AvatarCreatorConfig } from '../engine/types';
import { createRigFor, rigKeyOf, type AvatarRig, type CreatorStats } from '../runtime/avatarRig';
import { reportStage } from '../runtime/stage';
import { SceneView, assertWebGL2, knownPhoneClass, lowPowerNow, withWebGL2Context } from '@/core/gl';

export type ViewportStatus = 'loading' | 'ready' | 'error';

/** One character of the picture. */
export interface Figure {
  config: AvatarCreatorConfig;
  /** Clip to play (a name of `AVATAR_CLIPS`). */
  clip: string;
  /** Where it stands when there are two (docs/PROFILE-PAIRS.md); without it in the middle, looking at the viewer. */
  stand?: Stand;
}

interface Props {
  /** One character, or two that stand together; the number never changes while the view lives. */
  figures: readonly Figure[];
  /** Background colour of the 3D scene, from the theme; null = see-through (what the screen draws behind shows). */
  background: string | null;
  /** `bust` frames head and chest (the opening of a profile page); `full` is the whole body. */
  frame?: 'full' | 'bust';
  onStatus: (status: ViewportStatus, stats: CreatorStats | null, error: string | null) => void;
}

const FOV = 30;
/** Two characters on an old or a saving phone: at most this many pictures a second. */
const SLOW_FRAME_MS = 1000 / 24;
/** The shot frames a fixed 2.05 m (or the character, if taller), so the man and the woman are drawn at their real relative height. */
const FULL_FRAME_M = 2.05;
/** The head-and-chest shot: this much of the body (metres), its middle this far below the eyes. */
const BUST_FRAME_M = 0.6;
const BUST_BELOW_EYES_M = 0.05;
/**
 * The 3D character (or two who stand together) on a profile page: GLView + three.js renderer + one avatar rig each. Only a clearly sideways drag turns the character,
 * so the page around it still scrolls up and down. (The creator screen has its own stage: `CreatorStage.tsx`.)
 */
export function CreatorViewport({ figures, background, onStatus, frame = 'full' }: Props) {
  const want = useRef({ figures, background, onStatus, frame });
  want.current = { figures, background, onStatus, frame };
  const orbit = useRef<OrbitState>({ ...DEFAULT_ORBIT });
  const stop = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  const pan = useMemo(() => {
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
    let renderer: THREE.WebGLRenderer;
    try {
      // Android phones whose driver only gives OpenGL ES 2 (WebGL 1) land here: three.js would throw and close the app.
      assertWebGL2(gl);
      renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, alpha: true, powerPreference: 'high-performance' }));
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
    renderer.setClearAlpha(0);
    scene.background = bg === null ? null : new THREE.Color(bg);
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

    const slots = want.current.figures.map(() => ({ rig: null as AvatarRig | null, key: '', loading: false, playing: '' }));
    const slow = slots.length > 1 && (knownPhoneClass() === 'weak' || lowPowerNow());
    /** Seconds since everybody stands there. */
    let together = 0;
    /** A garment that could not be fetched is tried again once the avatar stands there (a few times). */
    let again: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    let shownHeight = 1.7;
    let camY = 1;
    let camD = 3;
    let yaw = orbit.current.yaw;
    let pitch = orbit.current.pitch;
    let zoom = orbit.current.zoom;
    let last = 0;
    let raf = 0;

    const loadRig = async (slot: (typeof slots)[number], config: AvatarCreatorConfig) => {
      slot.loading = true;
      want.current.onStatus('loading', null, null);
      try {
        const next = await createRigFor(config);
        if (!alive) {
          next.dispose();
          return;
        }
        slot.rig?.dispose();
        slot.rig = next;
        slot.key = rigKeyOf(config);
        slot.playing = '';
        if (next.incomplete && tries < 5) {
          clearTimeout(again);
          again = setTimeout(() => {
            for (const s of slots) if (s.rig?.incomplete) s.key = '';
          }, 8000 * ++tries);
        }
        // two people appear together, not one after the other
        const all = slots.every((s) => s.rig);
        scene.add(next.root);
        for (const s of slots) if (s.rig) s.rig.root.visible = all;
        shownHeight = next.height();
        if (all) want.current.onStatus('ready', next.stats(), null);
      } catch (e) {
        want.current.onStatus('error', null, e instanceof Error ? e.message : String(e));
      } finally {
        slot.loading = false;
      }
    };

    const render = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(render);
      if (slow && now - last < SLOW_FRAME_MS - 4) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
      last = now;
      const w = want.current;
      if (w.background !== bg) {
        bg = w.background;
        scene.background = bg === null ? null : new THREE.Color(bg);
      }
      if (slots.every((s) => s.rig)) together += dt;
      let eyes = 0;
      let tallest = 0;
      slots.forEach((slot, i) => {
        const f = w.figures[i];
        if (f && !slot.loading && slot.key !== rigKeyOf(f.config)) void loadRig(slot, f.config);
        const rig = slot.rig;
        if (!f || !rig) return;
        const clip = f.stand ? clipAt(f.stand, together, f.stand.sometimes ? (rig.clip(f.stand.sometimes.clip)?.duration ?? 0) : 0) : f.clip;
        if (clip !== slot.playing) {
          rig.play(clip);
          slot.playing = clip;
        }
        if (f.stand) {
          rig.root.position.set(f.stand.x, 0, f.stand.z);
          rig.root.rotation.y = f.stand.turn;
        }
        rig.applyLook(f.config);
        rig.update(dt, now / 1000);
        eyes += rig.eyeHeight() / slots.length;
        tallest = Math.max(tallest, rig.height());
      });
      if (tallest) shownHeight = approach(shownHeight, tallest, dt, 6);
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      camera.aspect = width / Math.max(1, height);
      const bust = w.frame === 'bust';
      floor.visible = !bust;
      const two = slots.length > 1;
      if (!slots.every((s) => s.rig)) eyes = shownHeight * 0.88;
      const fr = bust
        ? { targetY: eyes - (two ? PAIR_BELOW_EYES_M : BUST_BELOW_EYES_M), distance: framing(two ? PAIR_FRAME_M : BUST_FRAME_M, FOV, camera.aspect).distance }
        : framing(Math.max(FULL_FRAME_M, shownHeight), FOV, camera.aspect);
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
      clearTimeout(again);
      for (const s of slots) {
        s.rig?.dispose();
        s.rig = null;
      }
      renderer.dispose();
    };
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
      <SceneView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} msaaSamples={4} />
    </View>
  );
}
