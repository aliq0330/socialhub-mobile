import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { TopDownRenderer } from '../../components/TopDownRenderer';
import type { WorldRendererProps } from '../rendererRegistry';

import { applyPose, buildAvatar, lerpAngle, type AvatarRig } from './buildAvatar';
import { buildScene, cutAwayWalls, type BuiltScene } from './buildScene';
import { buildAvatarSpec, fallbackAvatarSpec, type AvatarSpec } from './avatarSpec';
import { chooseDetail, computeCamera } from './camera';
import { poseFor } from './pose';
import { buildSceneSpec } from './sceneSpec';
import { disposeShared } from './threeShared';
import { useT, translate } from '@/core/i18n';

const EMOTE_ICON: Record<string, string> = { wave: '👋', dance: '💃', clap: '👏', laugh: '😂', cry: '😢', celebrate: '🎉' };
const FRAME_MS = 33; // render at most ~30 fps: smooth enough, and kind to batteries and low-end GPUs

interface Label {
  id: string;
  x: number;
  y: number;
  name: string;
  emoji: string;
  self: boolean;
}

/** Texture-free canvas stand-in, the same shim expo-three uses, so three.js accepts an expo-gl context. */
function canvasFor(gl: ExpoWebGLRenderingContext): HTMLCanvasElement {
  const real = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas;
  if (real && typeof real.getContext === 'function') return real;
  return {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
    clientHeight: gl.drawingBufferHeight,
  } as unknown as HTMLCanvasElement;
}

/**
 * The 3D world: a Three.js scene drawn on an expo-gl surface. Avatars are assembled from the players' real avatar
 * configs (skin, hair, outfit colours, accessories, proportions) out of low-poly primitives, venues from the same
 * layout the engine collides against. It reads the engine's frame, never writes to it. Name tags are ordinary React
 * Native views positioned from the projected avatar positions, so text stays crisp and tappable.
 * If a graphics context cannot be created, it renders the 2D view instead and says so.
 */
function ThreeWorldViewBase(props: WorldRendererProps) {
  const t = useT();
  const { colors } = useTheme();
  const propsRef = useRef(props);
  propsRef.current = props;
  const [failure, setFailure] = useState<string | null>(null);
  const [labels, setLabels] = useState<Label[]>([]);
  const stop = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      const renderer = new THREE.WebGLRenderer({ canvas: canvasFor(gl), context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'low-power' });
      renderer.setPixelRatio(1);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(62, gl.drawingBufferWidth / gl.drawingBufferHeight, 0.1, 80);
      scene.add(new THREE.AmbientLight('#ffffff', 1.5));
      const sun = new THREE.DirectionalLight('#ffffff', 1.4);
      sun.position.set(4, 9, 5);
      scene.add(sun);

      let venueId = '';
      let built: BuiltScene | null = null;
      const rigs = new Map<string, AvatarRig>();
      const specs = new Map<string, { source: unknown; spec: AvatarSpec }>();
      const tmp = new THREE.Vector3();
      let sizeW = gl.drawingBufferWidth;
      let sizeH = gl.drawingBufferHeight;
      let raf = 0;
      let lastDraw = 0;
      let lastLabels = 0;
      let alive = true;
      let signature = '';

      const specFor = (userId: string, config: unknown): AvatarSpec => {
        const cached = specs.get(userId);
        if (cached && cached.source === config) return cached.spec;
        const spec = config ? buildAvatarSpec(config as Parameters<typeof buildAvatarSpec>[0]) : fallbackAvatarSpec(userId);
        specs.set(userId, { source: config, spec });
        return spec;
      };

      const loadVenue = (p: WorldRendererProps) => {
        if (built) {
          scene.remove(built.group);
          for (const g of built.owned) g.dispose();
        }
        const spec = buildSceneSpec(p.layout);
        built = buildScene(spec);
        scene.add(built.group);
        scene.background = new THREE.Color(spec.palette.sky);
        scene.fog = new THREE.Fog(spec.palette.fog, 16, 40);
        venueId = p.layout.venueId;
      };

      const draw = (now: number) => {
        const p = propsRef.current;
        if (p.layout.venueId !== venueId) loadVenue(p);
        const t = now / 1000;

        if (gl.drawingBufferWidth !== sizeW || gl.drawingBufferHeight !== sizeH) {
          sizeW = gl.drawingBufferWidth;
          sizeH = gl.drawingBufferHeight;
          renderer.setSize(sizeW, sizeH, false);
          camera.aspect = sizeW / sizeH;
        }

        const players = [...p.frame.others, p.frame.self];
        const distances = new Map<string, number>();
        for (const pl of players) distances.set(pl.userId, Math.hypot(pl.x - p.frame.self.x, pl.z - p.frame.self.z));
        const wantFull = chooseDetail(distances);

        const seen = new Set<string>();
        for (const pl of players) {
          seen.add(pl.userId);
          const spec = specFor(pl.userId, p.avatars?.get(pl.userId));
          const wanted: 'full' | 'simple' = pl.isSelf || wantFull.has(pl.userId) ? 'full' : 'simple';
          let rig = rigs.get(pl.userId);
          if (!rig || rig.detail !== wanted || rig.spec !== spec) {
            if (rig) scene.remove(rig.root);
            rig = buildAvatar(spec, wanted, (pl.userId.charCodeAt(0) % 17) * 0.37);
            rigs.set(pl.userId, rig);
            scene.add(rig.root);
          }
          rig.root.position.set(pl.x, 0, -pl.z);
          const target = -pl.rot;
          rig.yaw = rig.placed ? lerpAngle(rig.yaw, target, 0.35) : target;
          rig.placed = true;
          rig.root.rotation.y = rig.yaw;
          applyPose(rig, poseFor(pl.animation, pl.movement, t + rig.phase));
        }
        for (const [id, rig] of rigs) {
          if (!seen.has(id)) {
            scene.remove(rig.root);
            rigs.delete(id);
            specs.delete(id);
          }
        }

        const rig = computeCamera(p.frame.self, p.camera.yaw, p.camera.zoom);
        camera.fov = rig.fov;
        camera.position.set(rig.position.x, rig.position.y, rig.position.z);
        camera.lookAt(rig.target.x, rig.target.y, rig.target.z);
        // Shift the picture up so the player sits above the thumb controls, not behind them.
        camera.setViewOffset(sizeW, sizeH, 0, Math.round(sizeH * 0.1), sizeW, sizeH);
        camera.updateProjectionMatrix();
        if (built) cutAwayWalls(built, p.layout.bounds, rig.position.x, -rig.position.z);
        renderer.render(scene, camera);
        (gl as { endFrameEXP?: () => void }).endFrameEXP?.();

        if (now - lastLabels >= 120) {
          lastLabels = now;
          const next: Label[] = [];
          for (const pl of players) {
            const r = rigs.get(pl.userId);
            if (!r) continue;
            tmp.set(pl.x, (pl.movement === 'sit' ? 1.45 : 1.95) * (specs.get(pl.userId)?.spec.scale.height ?? 1), -pl.z).project(camera);
            if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.2 || Math.abs(tmp.y) > 1.2) continue;
            if (!pl.isSelf && (distances.get(pl.userId) ?? 0) > 22) continue;
            next.push({
              id: pl.userId,
              x: (tmp.x * 0.5 + 0.5) * p.width,
              y: (-tmp.y * 0.5 + 0.5) * p.height,
              name: pl.info.displayName,
              emoji: EMOTE_ICON[pl.animation] ?? '',
              self: pl.isSelf,
            });
          }
          const sig = next.map((l) => `${l.id}:${Math.round(l.x / 2)}:${Math.round(l.y / 2)}:${l.emoji}`).join('|');
          if (sig !== signature) {
            signature = sig;
            setLabels(next);
          }
        }
      };

      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        if (now - lastDraw < FRAME_MS) return;
        lastDraw = now;
        try {
          draw(now);
        } catch (e) {
          alive = false;
          cancelAnimationFrame(raf);
          setFailure(e instanceof Error ? e.message : translate('multiplayer.threeWorldViewBase.text3DViewStopped'));
        }
      };
      raf = requestAnimationFrame(loop);

      stop.current = () => {
        alive = false;
        cancelAnimationFrame(raf);
        if (built) for (const g of built.owned) g.dispose();
        disposeShared();
        renderer.dispose();
      };
    } catch (e) {
      setFailure(e instanceof Error ? e.message : translate('multiplayer.threeWorldViewBase.couldStart3DView'));
    }
  }, []);

  if (failure) {
    return (
      <View style={{ width: props.width, height: props.height }}>
        <TopDownRenderer {...props} />
        <View style={[styles.notice, { backgroundColor: colors.surface }]} pointerEvents="none">
          <Text variant="caption" tone="muted">
            {t('multiplayer.threeWorldViewBase.viewCouldNotStart', { reason: failure.slice(0, 80) })}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ width: props.width, height: props.height }} accessibilityLabel={t('multiplayer.threeWorldViewBase.virtualWorld3DView')}>
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      {labels.map((l) => (
        <Pressable
          key={l.id}
          disabled={l.self || !props.onSelectPlayer}
          onPress={() => props.onSelectPlayer?.(l.id)}
          style={[styles.tag, { left: l.x - 60, top: l.y - 22, backgroundColor: props.selectedUserId === l.id ? colors.primary : 'rgba(0,0,0,0.45)' }]}
          accessibilityRole="button"
          accessibilityLabel={l.self ? t('common.shared.you') : t('multiplayer.threeWorldViewBase.open', { name: l.name })}
        >
          <Text variant="caption" style={styles.tagText} numberOfLines={1}>
            {l.emoji ? `${l.emoji} ` : ''}
            {l.self ? t('common.shared.you') : l.name.length > 14 ? `${l.name.slice(0, 13)}…` : l.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { position: 'absolute', width: 120, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 2, paddingHorizontal: 6 },
  tagText: { color: '#FFFFFF' },
  notice: { position: 'absolute', left: 12, right: 12, bottom: 220, padding: 8, borderRadius: 10, opacity: 0.92 },
});

export const ThreeWorldView = memo(ThreeWorldViewBase);
