import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT, type TText } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { Button, Icon, Text, type IconName } from '@/shared/components';
import { showMessage } from '@/shared/utils';

import { AvatarChoicePanel } from '../components/AvatarChoicePanel';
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

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  stage: { overflow: 'hidden' as const, backgroundColor: t.colors.surface },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.overlay,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  name: {
    flex: 1,
    // minWidth 0 lets the field shrink below its intrinsic width (web inputs have one), so the buttons never leave a 320–390 pt screen.
    minWidth: 0,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: t.spacing.md,
    backgroundColor: t.colors.overlay,
    borderWidth: 1,
    borderColor: t.colors.border,
    color: t.colors.text,
    fontWeight: '600' as const,
  },
  side: { position: 'absolute' as const, right: t.spacing.md, gap: t.spacing.sm },
  views: { position: 'absolute' as const, left: t.spacing.md, right: t.spacing.md, bottom: t.spacing.sm, flexDirection: 'row' as const, justifyContent: 'center' as const, gap: t.spacing.xs },
  viewChip: { paddingHorizontal: t.spacing.md, minHeight: 32, borderRadius: 16, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  centre: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.md, padding: t.spacing.xl, paddingHorizontal: t.layout.minTouchTarget + t.spacing.xl }, // clear of the side button rail
  panel: { flex: 1 },
  panelContent: { padding: t.spacing.lg, gap: t.spacing.lg },
  hint: { position: 'absolute' as const, left: t.spacing.md, maxWidth: '60%' as const },
  note: { gap: t.spacing.xs },
  required: { gap: t.spacing.xs, padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
});

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.round}>
      <Icon name={icon} />
    </Pressable>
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

  const stageHeight = Math.round(height * 0.56);

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { height: stageHeight }]}>
        <CreatorViewport key={viewportKey} ref={viewport} config={config} clip={avatarClip(config)} background={theme.colors.surface} onStatus={onStatus} />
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
        <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
          <View style={styles.row}>
            {!required || status === 'error' ? <RoundButton icon="close" label={t('avatarCreator.ui.close')} onPress={close} /> : null}
            <TextInput
              style={styles.name}
              value={name}
              onChangeText={setName}
              placeholder={t('avatarCreator.ui.namePlaceholder')}
              placeholderTextColor={theme.colors.textMuted}
              accessibilityLabel={t('avatarCreator.ui.nameLabel')}
              maxLength={40}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={saving ? t('avatarCreator.ui.saving') : t('avatarCreator.ui.save')} onPress={() => void save()} disabled={saving} style={[styles.round, { backgroundColor: theme.colors.primary }]}>
              {saving ? <ActivityIndicator color={theme.colors.onPrimary} /> : <Icon name="checkmark" color={theme.colors.onPrimary} />}
            </Pressable>
          </View>
        </View>
        <View style={[styles.side, { top: insets.top + 64 }]} pointerEvents="box-none">
          <RoundButton icon="add-outline" label={t('avatarCreator.ui.zoomIn')} onPress={() => viewport.current?.zoomBy(0.8)} />
          <RoundButton icon="remove-outline" label={t('avatarCreator.ui.zoomOut')} onPress={() => viewport.current?.zoomBy(1.25)} />
        </View>
        {status === 'ready' ? (
          <Text variant="caption" tone="secondary" style={[styles.hint, { top: insets.top + 60 }]} pointerEvents="none">
            {t('avatarCreator.ui.rotateHint')}
          </Text>
        ) : null}
        <View style={styles.views} pointerEvents="box-none">
          {VIEWS.map((v) => (
            <Pressable
              key={v.id}
              accessibilityRole="button"
              onPress={() => {
                viewport.current?.focusFace(v.id === 'face');
                viewport.current?.showView(v.id === 'face' ? 'front' : v.id);
              }}
              style={styles.viewChip}
            >
              <Text variant="captionStrong">{v.label(t)}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView style={styles.panel} contentContainerStyle={[styles.panelContent, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        {required ? (
          <View style={styles.required}>
            <Text variant="bodyStrong">{t('avatarCreator.ui.requiredTitle')}</Text>
            <Text variant="caption" tone="secondary">
              {t('avatarCreator.ui.requiredHint')}
            </Text>
          </View>
        ) : null}
        <AvatarChoicePanel config={config} onChange={setConfig} onFocusFace={focusFace} />
        {stats ? (
          <View style={styles.note}>
            <Text variant="caption" tone="muted">
              {t('avatarCreator.ui.stats', { triangles: stats.triangles, cm: stats.heightCm })}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
