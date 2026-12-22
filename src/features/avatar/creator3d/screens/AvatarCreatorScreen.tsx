import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useT, type TText } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { Button, Chip, IconButton, Text } from '@/shared/components';
import { showMessage } from '@/shared/utils';

import { AvatarChoicePanel, type PanelTab } from '../components/AvatarChoicePanel';
import { CreatorViewport, type CreatorViewportHandle, type ViewportStatus } from '../components/CreatorViewport';
import { creatorKeys } from '../hooks/creatorQueries';
import type { ViewName } from '../engine/camera';
import { avatarClip } from '../engine/animations';
import { createDefaultCreatorConfig, normalizeCreatorConfig } from '../engine/config';
import type { AvatarCreatorConfig } from '../engine/types';
import type { CreatorStats } from '../runtime/avatarRig';
import { creatorConfigService } from '../services';
import { cleanName } from '../store/creatorLocal';
import { useCreatorStore } from '../store/creatorStore';
import { setStageSink } from '../runtime/stage';
import { clearCrumb, writeCrumb } from '../services/launchGuardStore';

const VIEWS: ReadonlyArray<{ id: ViewName | 'face'; label: TText }> = [
  { id: 'face', label: (t) => t('avatarCreator.ui.viewFace') },
  { id: 'front', label: (t) => t('avatarCreator.ui.viewFront') },
  { id: 'left', label: (t) => t('avatarCreator.ui.viewLeft') },
  { id: 'back', label: (t) => t('avatarCreator.ui.viewBack') },
  { id: 'right', label: (t) => t('avatarCreator.ui.viewRight') },
];

/** Heights of the bottom panel in the design: taller while the face is being set. */
const PANEL_HEIGHT = 354;
const FACE_PANEL_HEIGHT = 396;
const PANEL_RADIUS = 32;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { position: 'absolute' as const, left: 0, right: 0, top: 0, overflow: 'hidden' as const, backgroundColor: t.colors.stage[1] },
  plain: { backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 16, right: 16, flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
  centre: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.md, padding: t.spacing.xl },
  panel: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, borderTopLeftRadius: PANEL_RADIUS, borderTopRightRadius: PANEL_RADIUS, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  views: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  required: { gap: t.spacing.xs, padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
});

/** The stage light: brightest behind the upper body, darker towards the edges. */
function Backdrop({ inner, outer }: { inner: string; outer: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="creatorStage" cx="50%" cy="30%" rx="100%" ry="75%">
          <Stop offset="0" stopColor={inner} />
          <Stop offset="1" stopColor={outer} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#creatorStage)" />
    </Svg>
  );
}

function initialConfig(): AvatarCreatorConfig {
  const s = useCreatorStore.getState();
  return s.draft ?? s.saved ?? createDefaultCreatorConfig('female');
}

/**
 * The 3D avatar creator: a large live 3D character on top; below it the choice of the man or the woman, the face (sliders and
 * colours; the camera moves to the face while it is set), the clothes and the animation that plays on the profile page. Height
 * and body are fixed. A look saved by the old creators opens as the man or woman it had. Face/front/side/back views and zoom.
 *
 * It closes only with its X button (no swipe back: sideways drags turn the character). Opened with `?required=1` (first sign-in
 * without a 3D avatar) it cannot be left until the avatar is saved to the account; only if the 3D view fails to load does a
 * "skip for now" appear, so a broken device never traps anyone.
 */
export function AvatarCreatorScreen() {
  const t = useT();
  const theme = useTheme();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const userId = useCurrentUserId();
  const store = useCreatorStore();
  const queryClient = useQueryClient();
  const required = useLocalSearchParams<{ required?: string }>().required === '1';
  const [done, setDone] = useState(false);
  useNoSwipeBack();

  // crash guard: leave a breadcrumb of the loading stage; it is removed when the creator is ready or closed normally, so one
  // that is still there at the next launch means the app was killed while loading (see engine/launchGuard.ts)
  useEffect(() => {
    setStageSink((stage) => writeCrumb(stage, required));
    writeCrumb('open', required);
    return () => {
      setStageSink(null);
      clearCrumb();
    };
  }, [required]);

  const [config, setConfig] = useState<AvatarCreatorConfig>(initialConfig);
  const [name, setName] = useState(() => useCreatorStore.getState().name);
  const [status, setStatus] = useState<ViewportStatus>('loading');
  const [stats, setStats] = useState<CreatorStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewportKey, setViewportKey] = useState(0);
  const viewport = useRef<CreatorViewportHandle>(null);
  // a first-time visitor starts by choosing the man or the woman; afterwards the wardrobe opens first
  const [tab, setTab] = useState<PanelTab>(required ? 'body' : 'clothes');
  const [shoes, setShoes] = useState(false);

  // the required first-time creator cannot be left (Android back, any other route change) until saved, unless 3D failed
  usePreventRemove(required && !done && status !== 'error', () => {});
  useEffect(() => {
    if (done) router.replace('/');
  }, [done, router]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // the account copy wins over an older device draft, once
  const loadedRemote = useRef(false);
  useEffect(() => {
    if (!userId || loadedRemote.current) return;
    loadedRemote.current = true;
    void creatorConfigService.load(userId).then((r) => {
      if (!r.ok || !r.value) return;
      const local = useCreatorStore.getState();
      if (local.savedAt && local.savedAt >= r.value.config.updatedAt) return;
      setConfig(r.value.config);
      if (r.value.name) setName(r.value.name);
      useCreatorStore.getState().markSaved(r.value.config, r.value.name, r.value.config.updatedAt);
    });
  }, [userId]);

  // the device draft follows every change
  useEffect(() => {
    store.setDraft(config, cleanName(name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, name]);

  const onStatus = useCallback((s: ViewportStatus, st: CreatorStats | null, e: string | null) => {
    setStatus(s);
    if (s === 'ready') clearCrumb(); // the creator got through loading: the launch is fine
    if (st) setStats(st);
    setError(e);
  }, []);

  const save = async () => {
    const at = new Date().toISOString();
    const saved = normalizeCreatorConfig({ ...config, updatedAt: at });
    const clean = cleanName(name);
    store.markSaved(saved, clean, at);
    if (!userId) {
      showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.savedLocalSignedOut'));
      return;
    }
    setSaving(true);
    const r = await creatorConfigService.save({ userId, config: saved, name: clean });
    setSaving(false);
    if (r.ok) {
      // profiles and rooms show the new avatar right away
      queryClient.setQueryData(creatorKeys.of(userId), { config: saved, name: clean });
      showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.savedCloud'));
      if (required) setDone(true);
    } else if (r.error.code === 'not_available') showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.savedLocal'));
    else showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.saveFailed'));
  };

  // the face settings show the face up close; the camera turns to the front once, when the close-up starts
  const faceFocused = useRef(false);
  const focusFace = useCallback((on: boolean) => {
    if (faceFocused.current === on) return;
    faceFocused.current = on;
    viewport.current?.focusFace(on);
    if (on) viewport.current?.showView('front');
  }, []);

  const panelHeight = (tab === 'face' ? FACE_PANEL_HEIGHT : PANEL_HEIGHT) + Math.max(0, insets.bottom - 16);
  // the 3D view keeps one size (resizing a GL view is unreliable); the taller face panel simply covers more of it
  const stageHeight = Math.max(240, height - PANEL_HEIGHT - Math.max(0, insets.bottom - 16) + PANEL_RADIUS);

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { height: stageHeight }, tab === 'face' && styles.plain]}>
        {/* the face close-up stands on the plain page, without the stage light */}
        {tab === 'face' ? null : <Backdrop inner={theme.colors.stage[0]} outer={theme.colors.stage[1]} />}
        <CreatorViewport key={viewportKey} ref={viewport} config={config} clip={avatarClip(config)} background={null} floor={false} frame={tab === 'clothes' && shoes ? 'full' : 'stage'} onStatus={onStatus} />
        {status !== 'ready' ? (
          <View style={styles.centre} pointerEvents={status === 'error' ? 'auto' : 'none'}>
            {status === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
            <Text variant="bodyStrong" style={{ textAlign: 'center' }}>
              {status === 'error' ? t('avatarCreator.ui.loadFailed') : t('avatarCreator.ui.loading')}
            </Text>
            {status === 'error' && error ? (
              <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
                {error}
              </Text>
            ) : null}
            {status === 'error' ? <Button label={t('avatarCreator.ui.retry')} onPress={() => setViewportKey((k) => k + 1)} /> : null}
            {status === 'error' && required ? <Button label={t('avatarCreator.ui.skipForNow')} variant="ghost" onPress={() => router.replace('/')} /> : null}
          </View>
        ) : null}
      </View>

      <View style={[styles.top, { top: insets.top }]} pointerEvents="box-none">
        {!required || status === 'error' ? <IconButton icon="close" label={t('avatarCreator.ui.close')} variant="glass" onPress={close} /> : <View />}
        <Button label={t('avatarCreator.ui.save')} compact height={44} loading={saving} onPress={() => void save()} />
      </View>

      <View style={[styles.panel, { height: panelHeight }]}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16, gap: 12 }} keyboardShouldPersistTaps="handled">
          {required ? (
            <View style={styles.required}>
              <Text variant="bodyStrong">{t('avatarCreator.ui.requiredTitle')}</Text>
              <Text variant="caption" tone="secondary">
                {t('avatarCreator.ui.requiredHint')}
              </Text>
            </View>
          ) : null}
          <AvatarChoicePanel onShoes={setShoes}
            config={config}
            onChange={setConfig}
            tab={tab}
            onTabChange={setTab}
            onFocusFace={focusFace}
            name={name}
            onNameChange={setName}
            characterExtra={
              <>
                <View style={styles.views}>
                  {VIEWS.map((v) => (
                    <Chip
                      key={v.id}
                      label={v.label(t)}
                      onPress={() => {
                        viewport.current?.focusFace(v.id === 'face');
                        viewport.current?.showView(v.id === 'face' ? 'front' : v.id);
                      }}
                    />
                  ))}
                </View>
                <Text variant="caption" tone="muted">
                  {t('avatarCreator.ui.rotateHint')}
                </Text>
                {stats ? (
                  <Text variant="caption" tone="muted">
                    {t('avatarCreator.ui.stats', { triangles: stats.triangles, cm: stats.heightCm })}
                  </Text>
                ) : null}
              </>
            }
          />
        </ScrollView>
      </View>
    </View>
  );
}
