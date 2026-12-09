import { router } from 'expo-router';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Icon, Notice, Text } from '@/shared/components';

import { CHARACTER_IDS, availableOutfits, type CharacterId, type ClipName, type OutfitId } from '../rendering/three/characters/characterSpec';
import { instantiate, loadAnimations, loadCharacter, type AnimationSet, type CharacterInstance, type CharacterTemplate } from '../rendering/three/characters/loadCharacter';
import { translate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  pill: { flex: 1, minHeight: 44, borderRadius: 22, justifyContent: 'center' as const, paddingHorizontal: t.spacing.md, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  panel: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, padding: t.spacing.md, gap: t.spacing.sm, backgroundColor: t.colors.overlay, borderTopWidth: 1, borderTopColor: t.colors.border },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm },
});

const clips = (): Array<[ClipName, string]> => [
  ['Idle_Loop', translate('multiplayer.characterLabScreen.idle')],
  ['Walk_Loop', translate('common.shared.walk')],
  ['Idle_Talking_Loop', translate('multiplayer.characterLabScreen.talk')],
  ['Interact', translate('multiplayer.characterLabScreen.interact')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Dance_Loop', translate('common.shared.dance')],
  ['Dance_HipHop', translate('multiplayer.characterLabScreen.hipHop')],
  ['Dance_Robot', translate('multiplayer.characterLabScreen.robot')],
  ['Sitting_Idle_Loop', translate('multiplayer.characterLabScreen.sit')],
];
const OUTFIT_LABEL: Record<OutfitId, string> = { get original() { return translate('multiplayer.characterLabScreen.original'); }, get formal() { return translate('multiplayer.characterLabScreen.formal'); }, get shirt() { return translate('multiplayer.characterLabScreen.shirt'); }, get tee() { return translate('multiplayer.characterLabScreen.tShirt'); } };

interface Stats {
  loadMs: number;
  triangles: number;
  heightM: number;
}

/**
 * EXPERIMENT: photo-real skinned characters (Rocketbox-based GLB models) with real animation clips, shown on their own
 * so a person can judge whether the approach works on a phone before it is wired into the world. Everything here is
 * unverified on a phone; the screen shows exactly what loaded, how long it took and any error.
 */
export function CharacterLabScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [characterId, setCharacterId] = useState<CharacterId>('sophia');
  const [outfit, setOutfit] = useState<OutfitId>('tee');
  const [clip, setClip] = useState<ClipName>('Idle_Loop');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [outfits, setOutfits] = useState<OutfitId[]>(['tee']);
  const [fps, setFps] = useState(0);

  const want = useRef({ characterId, outfit, clip });
  want.current = { characterId, outfit, clip };
  const yaw = useRef(0);
  const stop = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderMove: (_e, g) => {
          yaw.current += g.dx * 0.00015 + (g.vx || 0) * 0.02;
        },
      }),
    [],
  );

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    let alive = true;
    try {
      const canvas = ((gl as unknown as { canvas?: HTMLCanvasElement }).canvas ?? {
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        style: {},
        addEventListener: () => {},
        removeEventListener: () => {},
        clientHeight: gl.drawingBufferHeight,
      }) as HTMLCanvasElement;
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'low-power' });
      renderer.setPixelRatio(1);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#D8DEEA');
      scene.add(new THREE.HemisphereLight('#ffffff', '#6f7488', 1.1));
      const sun = new THREE.DirectionalLight('#ffffff', 1.3);
      sun.position.set(2, 4, 3);
      scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32), new THREE.MeshLambertMaterial({ color: '#B9C0D0' }));
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);
      const camera = new THREE.PerspectiveCamera(38, gl.drawingBufferWidth / gl.drawingBufferHeight, 0.05, 30);

      let anims: AnimationSet | null = null;
      const templates = new Map<CharacterId, CharacterTemplate>();
      let instance: CharacterInstance | null = null;
      let shown = { id: '' as CharacterId | '', outfit: '' as OutfitId | '', clip: '' as ClipName | '' };
      let loadingId: CharacterId | null = null;
      let last = 0;
      let frames = 0;
      let fpsAt = 0;
      let raf = 0;
      let sizeW = gl.drawingBufferWidth;
      let sizeH = gl.drawingBufferHeight;

      const frame = (box: THREE.Box3, root: THREE.Object3D) => {
        box.setFromObject(root);
        const h = Math.max(0.5, box.max.y - box.min.y);
        // Far enough that the whole body sits between the status card (top) and the control panel (bottom).
        camera.position.set(0, h * 0.62, h * 3.1);
        camera.lookAt(0, h * 0.46, 0);
        return h;
      };

      const swapIn = async (id: CharacterId) => {
        if (loadingId === id) return;
        loadingId = id;
        setStatus('loading');
        const started = Date.now();
        try {
          if (!anims) anims = await loadAnimations();
          let tpl = templates.get(id);
          if (!tpl) {
            tpl = await loadCharacter(id);
            templates.set(id, tpl);
          }
          if (!alive) return;
          if (instance) scene.remove(instance.root);
          instance = instantiate(tpl, anims);
          scene.add(instance.root);
          const offered = availableOutfits(tpl.meshNames);
          setOutfits(offered);
          const wanted = want.current.outfit;
          const use = offered.includes(wanted) ? wanted : (offered[0] ?? 'original');
          if (use !== wanted) setOutfit(use);
          const triangles = instance.setOutfit(use);
          instance.play(want.current.clip);
          instance.update(0.001);
          const h = frame(new THREE.Box3(), instance.root);
          shown = { id, outfit: use, clip: want.current.clip };
          setStats({ loadMs: Date.now() - started, triangles: Math.round(triangles), heightM: h });
          setStatus('ready');
          setError(null);
        } catch (e) {
          if (!alive) return;
          setStatus('error');
          setError(e instanceof Error ? e.message : String(e));
        } finally {
          loadingId = null;
        }
      };
      void swapIn(want.current.characterId);

      const loop = (now: number) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.1, (now - (last || now)) / 1000);
        last = now;
        try {
          const w = want.current;
          if (w.characterId !== shown.id && loadingId !== w.characterId) void swapIn(w.characterId);
          if (instance && shown.id === w.characterId) {
            if (w.outfit !== shown.outfit) {
              const tri = instance.setOutfit(w.outfit);
              shown.outfit = w.outfit;
              setStats((s) => (s ? { ...s, triangles: Math.round(tri) } : s));
            }
            if (w.clip !== shown.clip) {
              instance.play(w.clip, { loop: w.clip !== 'Interact', timeScale: w.clip === 'Walk_Loop' ? 1.35 : 1 });
              shown.clip = w.clip;
            }
            instance.update(dt);
            instance.root.rotation.y = yaw.current;
          }
          if (gl.drawingBufferWidth !== sizeW || gl.drawingBufferHeight !== sizeH) {
            sizeW = gl.drawingBufferWidth;
            sizeH = gl.drawingBufferHeight;
            renderer.setSize(sizeW, sizeH, false);
            camera.aspect = sizeW / sizeH;
            camera.updateProjectionMatrix();
          }
          renderer.render(scene, camera);
          (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
          frames += 1;
          if (now - fpsAt >= 1000) {
            setFps(Math.round((frames * 1000) / (now - fpsAt || 1)));
            frames = 0;
            fpsAt = now;
          }
        } catch (e) {
          alive = false;
          cancelAnimationFrame(raf);
          setStatus('error');
          setError(e instanceof Error ? e.message : String(e));
        }
      };
      raf = requestAnimationFrame(loop);
      stop.current = () => {
        alive = false;
        cancelAnimationFrame(raf);
        renderer.dispose();
      };
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  return (
    <View style={styles.root}>
      <View style={{ width, height }} {...pan.panHandlers}>
        <GLView style={{ width, height }} onContextCreate={onContextCreate} />
      </View>

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.topRow}>
          <Pressable style={styles.round} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.world))} accessibilityRole="button" accessibilityLabel={t('common.shared.back')}>
            <Icon name="chevron-back" size={22} />
          </Pressable>
          <View style={styles.pill}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {t('multiplayer.characterLabScreen.text3DCharacterTestExperimental')}</Text>
          </View>
        </View>
        <Notice
          tone={status === 'error' ? 'error' : 'info'}
          title={status === 'loading' ? t('multiplayer.characterLabScreen.loading') : status === 'error' ? t('multiplayer.characterLabScreen.couldShowCharacter') : t('multiplayer.characterLabScreen.loaded')}
          message={
            status === 'error'
              ? t('multiplayer.characterLabScreen.errorSendBack', { error: error ?? t('multiplayer.characterLabScreen.unknownError') })
              : stats
                ? t('multiplayer.characterLabScreen.stats', { loadMs: stats.loadMs, triangles: stats.triangles, height: stats.heightM.toFixed(2), fps })
                : t('multiplayer.characterLabScreen.readingCharacterFiles')
          }
        />
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + 12 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {CHARACTER_IDS.map((id) => (
            <Chip key={id} label={id === 'sophia' ? t('multiplayer.characterLabScreen.sophia') : t('multiplayer.characterLabScreen.daniel')} selected={characterId === id} onPress={() => setCharacterId(id)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {outfits.map((o) => (
            <Chip key={o} label={OUTFIT_LABEL[o]} selected={outfit === o} onPress={() => setOutfit(o)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {clips().map(([id, label]) => (
            <Chip key={id} label={label} selected={clip === id} onPress={() => setClip(id)} />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
