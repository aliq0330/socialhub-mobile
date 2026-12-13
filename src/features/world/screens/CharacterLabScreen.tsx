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
import { instantiateSocialHub, loadSocialHub, type SocialHubInstance, type SocialHubTemplate } from '../rendering/three/characters/loadSocialHub';
import { instantiateAra, loadAra, recolorAra, type AraTemplate } from '../rendering/three/characters/loadAra';
import { ARA_CLIPS, ARA_DEFAULT_LOOK, ARA_HAIR_COLORS, ARA_IDS, ARA_OUTFIT_COLORS, ARA_SHOE_COLORS, ARA_SKIN_TONES, isAraId, type AraId, type AraLook, type AraSwatch } from '../rendering/three/characters/araSpec';
import { SOCIALHUB_IDS, isSocialHubId, socialHubOutfits, type SocialHubClip, type SocialHubId, type SocialHubOutfit } from '../rendering/three/characters/socialHubSpec';
import { translate, useT } from '@/core/i18n';
import { assertWebGL2, withWebGL2Context } from '@/core/gl';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  pill: { flex: 1, minHeight: 44, borderRadius: 22, justifyContent: 'center' as const, paddingHorizontal: t.spacing.md, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  panel: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, padding: t.spacing.md, gap: t.spacing.sm, backgroundColor: t.colors.overlay, borderTopWidth: 1, borderTopColor: t.colors.border },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm },
  swatchRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: t.colors.border },
  swatchOn: { borderColor: t.colors.primary, borderWidth: 3 },
});

/** A row of colour dots for the Ara characters' skin, hair, outfit and shoe colours. */
function SwatchRow({ label, swatches, value, onPick }: { label: string; swatches: readonly AraSwatch[]; value: string; onPick: (id: string) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.swatchRow}>
      <Text variant="caption" numberOfLines={1} style={{ width: 84 }}>
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {swatches.map((sw) => (
          <Pressable key={sw.id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: value === sw.id }} onPress={() => onPick(sw.id)} style={[styles.swatch, { backgroundColor: sw.color }, value === sw.id && styles.swatchOn]} />
        ))}
      </ScrollView>
    </View>
  );
}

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
const SH_CLIPS = (): Array<[SocialHubClip, string]> => [
  ['Idle', translate('multiplayer.characterLabScreen.idle')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Walking', translate('common.shared.walk')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Running', translate('multiplayer.characterLabScreen.run')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Waving', translate('multiplayer.characterLabScreen.wave')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Dancing', translate('common.shared.dance')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Celebrating', translate('multiplayer.characterLabScreen.celebrate')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Sitting', translate('multiplayer.characterLabScreen.sit')], // i18n-ignore: first value is the clip name inside the GLB file
];
const SH_OUTFIT_LABEL: Record<SocialHubOutfit, string> = {
  get casual() { return translate('multiplayer.characterLabScreen.outfitCasual'); },
  get hoodie() { return translate('multiplayer.characterLabScreen.outfitHoodie'); },
  get formal() { return translate('multiplayer.characterLabScreen.formal'); },
  get leather() { return translate('multiplayer.characterLabScreen.outfitLeather'); },
  get sport() { return translate('multiplayer.characterLabScreen.outfitSport'); },
  get jacket() { return translate('multiplayer.characterLabScreen.outfitJacket'); },
  get gown() { return translate('multiplayer.characterLabScreen.outfitGown'); },
};
const OUTFIT_LABEL: Record<OutfitId, string> = { get original() { return translate('multiplayer.characterLabScreen.original'); }, get formal() { return translate('multiplayer.characterLabScreen.formal'); }, get shirt() { return translate('multiplayer.characterLabScreen.shirt'); }, get tee() { return translate('multiplayer.characterLabScreen.tShirt'); } };

type AnyId = CharacterId | SocialHubId | AraId;
const ARA_CLIP_LABEL = (): Array<[string, string]> => [
  ['Idle', translate('multiplayer.characterLabScreen.idle')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Walk', translate('common.shared.walk')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Run', translate('multiplayer.characterLabScreen.run')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Wave', translate('multiplayer.characterLabScreen.wave')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Cheer', translate('multiplayer.characterLabScreen.celebrate')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Dance (groove)', translate('common.shared.dance')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Sit idle (chair)', translate('multiplayer.characterLabScreen.sit')], // i18n-ignore: first value is the clip name inside the GLB file
  ['Talk', translate('multiplayer.characterLabScreen.talk')], // i18n-ignore: first value is the clip name inside the GLB file
];
const SH_DEFAULT_CLIP: SocialHubClip = 'Idle'; // i18n-ignore: clip name
const RH_DEFAULT_CLIP: ClipName = 'Idle_Loop';
const isLooping = (clip: string) => clip !== 'Interact' && clip !== 'Waving';
const timeScaleFor = (clip: string) => (clip === 'Walk_Loop' ? 1.35 : 1);

/** One shape for both character families, so the render loop does not care which one is shown. */
interface Shown {
  root: THREE.Group;
  setOutfit(outfit: string): number;
  play(clip: string, opts?: { loop?: boolean; timeScale?: number }): void;
  update(dt: number): void;
}

const outfitLabel = (o: string): string => (o in OUTFIT_LABEL ? OUTFIT_LABEL[o as OutfitId] : o in SH_OUTFIT_LABEL ? SH_OUTFIT_LABEL[o as SocialHubOutfit] : o);

interface Stats {
  loadMs: number;
  triangles: number;
  heightM: number;
  missingTextures: number;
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
  const [characterId, setCharacterId] = useState<AnyId>('sophia');
  const [outfit, setOutfit] = useState<string>('tee');
  const [clip, setClip] = useState<string>('Idle_Loop');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [outfits, setOutfits] = useState<string[]>(['tee']);
  const [fps, setFps] = useState(0);

  const [look, setLook] = useState<AraLook>({ ...ARA_DEFAULT_LOOK });

  const want = useRef({ characterId, outfit, clip, look });
  want.current = { characterId, outfit, clip, look };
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
      assertWebGL2(gl);
      const renderer = withWebGL2Context(gl, () => new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'low-power' }));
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
      const shTemplates = new Map<SocialHubId, SocialHubTemplate>();
      let instance: Shown | null = null;
      const araTemplates = new Map<AraId, AraTemplate>();
      let shown = { id: '' as AnyId | '', outfit: '', clip: '', look: null as AraLook | null };
      let missingTextures = 0;
      let loadingId: AnyId | null = null;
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

      const swapIn = async (id: AnyId) => {
        if (loadingId === id) return;
        loadingId = id;
        setStatus('loading');
        const started = Date.now();
        try {
          let next: Shown;
          let offered: string[];
          let defaultClip: string;
          let defaultOutfit: string;
          let validClips: string[];
          missingTextures = 0;
          if (isAraId(id)) {
            let ara = araTemplates.get(id);
            if (!ara) {
              ara = await loadAra(id, want.current.look);
              araTemplates.set(id, ara);
            }
            missingTextures = ara.missingTextures;
            const inst = instantiateAra(ara);
            const araTriangles = ara.triangles;
            next = { root: inst.root, setOutfit: () => araTriangles, play: inst.play, update: inst.update };
            offered = [];
            defaultClip = 'Idle'; // i18n-ignore: clip name inside the GLB file
            defaultOutfit = '';
            validClips = [...ARA_CLIPS];
          } else if (isSocialHubId(id)) {
            let sh = shTemplates.get(id);
            if (!sh) {
              sh = await loadSocialHub(id);
              shTemplates.set(id, sh);
            }
            next = instantiateSocialHub(sh) as SocialHubInstance & Shown;
            offered = socialHubOutfits(id);
            defaultClip = SH_DEFAULT_CLIP;
            defaultOutfit = 'casual';
            validClips = SH_CLIPS().map(([c]) => c);
          } else {
            if (!anims) anims = await loadAnimations();
            let tpl = templates.get(id);
            if (!tpl) {
              tpl = await loadCharacter(id);
              templates.set(id, tpl);
            }
            next = instantiate(tpl, anims) as CharacterInstance & Shown;
            offered = availableOutfits(tpl.meshNames);
            defaultClip = RH_DEFAULT_CLIP;
            defaultOutfit = 'tee';
            validClips = clips().map(([c]) => c);
          }
          if (!alive) return;
          if (instance) scene.remove(instance.root);
          instance = next;
          scene.add(instance.root);
          setOutfits(offered);
          const wanted = want.current.outfit;
          const use = offered.includes(wanted) ? wanted : offered.includes(defaultOutfit) ? defaultOutfit : (offered[0] ?? 'original');
          if (use !== wanted) setOutfit(use);
          const wantedClip = want.current.clip;
          const useClip = validClips.includes(wantedClip) ? wantedClip : defaultClip;
          if (useClip !== wantedClip) setClip(useClip);
          const triangles = instance.setOutfit(use);
          instance.play(useClip);
          instance.update(0.001);
          const h = frame(new THREE.Box3(), instance.root);
          shown = { id, outfit: use, clip: useClip, look: null };
          if (isAraId(id)) {
            const t0 = araTemplates.get(id);
            if (t0) recolorAra(t0, want.current.look);
            shown.look = want.current.look;
          }
          setStats({ loadMs: Date.now() - started, triangles: Math.round(triangles), heightM: h, missingTextures });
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
            if (isAraId(w.characterId) && shown.look !== w.look) {
              const t0 = araTemplates.get(w.characterId);
              if (t0) recolorAra(t0, w.look);
              shown.look = w.look;
            }
            if (w.clip !== shown.clip) {
              instance.play(w.clip, { loop: isLooping(w.clip), timeScale: timeScaleFor(w.clip) });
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
                ? t('multiplayer.characterLabScreen.stats', { loadMs: stats.loadMs, triangles: stats.triangles, height: stats.heightM.toFixed(2), fps }) +
                  (stats.missingTextures > 0 ? `\n${t('multiplayer.characterLabScreen.texturesMissing', { count: stats.missingTextures })}` : '')
                : t('multiplayer.characterLabScreen.readingCharacterFiles')
          }
        />
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + 12 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {ARA_IDS.map((id) => (
            <Chip key={id} label={id === 'ara_male' ? t('multiplayer.characterLabScreen.araMan') : t('multiplayer.characterLabScreen.araWoman')} selected={characterId === id} onPress={() => setCharacterId(id)} />
          ))}
          {SOCIALHUB_IDS.map((id) => (
            <Chip key={id} label={id === 'sh_male' ? t('multiplayer.characterLabScreen.socialhubMan') : t('multiplayer.characterLabScreen.socialhubWoman')} selected={characterId === id} onPress={() => setCharacterId(id)} />
          ))}
          {CHARACTER_IDS.map((id) => (
            <Chip key={id} label={id === 'sophia' ? t('multiplayer.characterLabScreen.sophia') : t('multiplayer.characterLabScreen.daniel')} selected={characterId === id} onPress={() => setCharacterId(id)} />
          ))}
        </ScrollView>
        {isAraId(characterId) ? (
          <>
            <SwatchRow label={t('multiplayer.characterLabScreen.skinTone')} swatches={ARA_SKIN_TONES} value={look.skin} onPick={(id) => setLook((l) => ({ ...l, skin: id }))} />
            <SwatchRow label={t('multiplayer.characterLabScreen.hairColor')} swatches={ARA_HAIR_COLORS} value={look.hair} onPick={(id) => setLook((l) => ({ ...l, hair: id }))} />
            <SwatchRow label={t('multiplayer.characterLabScreen.outfitColor')} swatches={ARA_OUTFIT_COLORS} value={look.outfit} onPick={(id) => setLook((l) => ({ ...l, outfit: id }))} />
            <SwatchRow label={t('multiplayer.characterLabScreen.shoeColor')} swatches={ARA_SHOE_COLORS} value={look.shoes} onPick={(id) => setLook((l) => ({ ...l, shoes: id }))} />
          </>
        ) : null}
        {outfits.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {outfits.map((o) => (
            <Chip key={o} label={outfitLabel(o)} selected={outfit === o} onPress={() => setOutfit(o)} />
          ))}
        </ScrollView>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {(isAraId(characterId) ? ARA_CLIP_LABEL() : isSocialHubId(characterId) ? SH_CLIPS() : clips()).map(([id, label]) => (
            <Chip key={id} label={label} selected={clip === id} onPress={() => setClip(id)} />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
