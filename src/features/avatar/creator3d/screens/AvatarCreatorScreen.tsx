import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT, type TText } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useCurrentUserId } from '@/features/account/public';
import { Button, Chip, Icon, Text, type IconName } from '@/shared/components';
import { confirmAction, showMessage } from '@/shared/utils';

import { STYLIZED_TABS, StylizedPanel, type StylizedCategory, type StylizedTab } from '../components/StylizedPanel';
import { CreatorViewport, type CreatorViewportHandle, type ViewportStatus } from '../components/CreatorViewport';
import { creatorKeys } from '../hooks/creatorQueries';
import type { ViewName } from '../engine/camera';
import { asStylized, createStylizedConfig, creatorConfigsEqual, normalizeCreatorConfig, randomStylizedConfig } from '../engine/config';
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from '../engine/history';
import type { CameraFocus } from '../engine/sliders';
import type { AvatarCreatorConfig } from '../engine/types';
import { avatarClip } from '../engine/dances';
import { stylizedTabLabel } from '../labels';
import type { CreatorStats } from '../runtime/avatarRig';
import { creatorConfigService } from '../services';
import { MAX_FAVOURITES, cleanName } from '../store/creatorLocal';
import { useCreatorStore } from '../store/creatorStore';
import { setStageSink } from '../runtime/stage';
import { clearCrumb, writeCrumb } from '../services/launchGuardStore';

const CATEGORY_ICON: Readonly<Record<StylizedCategory, IconName>> = {
  skin: 'color-palette-outline',
  hair: 'cut-outline',
  face: 'happy-outline',
  eyes: 'eye-outline',
  brows: 'remove-outline',
  top: 'shirt-outline',
  bottom: 'walk-outline',
  shoes: 'footsteps-outline',
  jewellery: 'diamond-outline',
  accessories: 'glasses-outline',
  dance: 'musical-notes-outline',
};

/** Where the camera looks for each category. */
const CATEGORY_FOCUS: Readonly<Record<StylizedCategory, CameraFocus>> = {
  skin: 'full',
  hair: 'face',
  face: 'face',
  eyes: 'face',
  brows: 'face',
  top: 'upper',
  bottom: 'full',
  shoes: 'feet',
  jewellery: 'upper',
  accessories: 'face',
  dance: 'full',
};

/** Label key of each tab (written out so the translation check sees every key). */
const TAB_KEY: Readonly<Record<StylizedTab, 'avatarCreator.stylized.tab.body' | 'avatarCreator.stylized.tab.outfit' | 'avatarCreator.stylized.tab.animation'>> = {
  body: 'avatarCreator.stylized.tab.body',
  outfit: 'avatarCreator.stylized.tab.outfit',
  animation: 'avatarCreator.stylized.tab.animation',
};

const TAB_ORDER: readonly StylizedTab[] = ['body', 'outfit', 'animation'];

/** Room for at least two 44 pt buttons per column. */
const SIDE_MIN = 96;

const VIEWS: ReadonlyArray<{ id: ViewName; label: TText }> = [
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
  roundOff: { opacity: 0.4 },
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
  // On short screens the 8 buttons wrap into a second column (to the left) instead of running under the view chips.
  side: { position: 'absolute' as const, right: t.spacing.md, gap: t.spacing.sm, flexDirection: 'column' as const, flexWrap: 'wrap-reverse' as const, alignContent: 'flex-start' as const },
  views: { position: 'absolute' as const, left: t.spacing.md, right: t.spacing.md, bottom: t.spacing.sm, flexDirection: 'row' as const, justifyContent: 'center' as const, gap: t.spacing.xs },
  viewChip: { paddingHorizontal: t.spacing.md, minHeight: 32, borderRadius: 16, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  centre: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.md, padding: t.spacing.xl, paddingHorizontal: t.layout.minTouchTarget + t.spacing.xl }, // clear of the side button rail
  tabs: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  segment: { flexDirection: 'row' as const, margin: t.spacing.sm, marginBottom: t.spacing.xs, padding: t.spacing.xxs, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceSecondary },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: t.radius.pill, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: t.spacing.md },
  segmentOn: { backgroundColor: t.colors.primary },
  tabRow: { paddingHorizontal: t.spacing.sm, gap: t.spacing.xs },
  tab: { minWidth: 64, paddingVertical: t.spacing.sm, paddingHorizontal: t.spacing.sm, alignItems: 'center' as const, gap: t.spacing.xxs, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: t.colors.primary },
  panel: { flex: 1 },
  panelContent: { padding: t.spacing.lg, gap: t.spacing.lg },
  favRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  note: { gap: t.spacing.xs },
  hint: { position: 'absolute' as const, left: t.spacing.md, maxWidth: '60%' as const },
  required: { gap: t.spacing.xs, padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
});

function RoundButton({ icon, label, onPress, disabled, onPressIn, onPressOut }: { icon: IconName; label: string; onPress?: () => void; disabled?: boolean; onPressIn?: () => void; onPressOut?: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={4}
      style={[styles.round, disabled && styles.roundOff]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

function initialConfig(): AvatarCreatorConfig {
  const s = useCreatorStore.getState();
  const c = s.draft ?? s.saved;
  return c ? asStylized(c) : createStylizedConfig('female');
}

/**
 * The 3D avatar creator: a large live 3D character on top; below it two tabs, Body (skin, hair, face, eyes, brows) and Outfit
 * (top, bottom, shoes, jewellery, accessories). The two stylized bodies (one man, one woman) have a fixed height, weight and
 * head; men and women have their own hair styles, clothes, jewellery and accessories. A look saved before the stylized
 * avatars opens as the default of its sex. Undo/redo, random, reset, hold-to-compare with the last saved look, favourites,
 * front/side/back views and a saved camera angle.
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

  const [history, setHistory] = useState<History<AvatarCreatorConfig>>(() => createHistory(initialConfig()));
  const [preview, setPreview] = useState<AvatarCreatorConfig | null>(null);
  const [comparing, setComparing] = useState(false);
  const [tab, setTab] = useState<StylizedTab>('body');
  const [category, setCategory] = useState<StylizedCategory>('skin');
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

  const present = history.present;
  const shown = comparing && store.saved ? store.saved : (preview ?? present);

  // the account copy wins over an older device draft, once
  const loadedRemote = useRef(false);
  useEffect(() => {
    if (!userId || loadedRemote.current) return;
    loadedRemote.current = true;
    void creatorConfigService.load(userId).then((r) => {
      if (!r.ok || !r.value) return;
      const local = useCreatorStore.getState();
      if (local.savedAt && local.savedAt >= r.value.config.updatedAt) return;
      setHistory((h) => commit(h, asStylized(r.value!.config), creatorConfigsEqual));
      if (r.value.name) setName(r.value.name);
      useCreatorStore.getState().markSaved(r.value.config, r.value.name, r.value.config.updatedAt);
    });
  }, [userId]);

  // the device draft follows every finished change
  useEffect(() => {
    store.setDraft(present, cleanName(name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present, name]);

  const commitConfig = useCallback((next: AvatarCreatorConfig) => {
    setPreview(null);
    setHistory((h) => commit(h, next, creatorConfigsEqual));
  }, []);

  const onStatus = useCallback((s: ViewportStatus, st: CreatorStats | null, e: string | null) => {
    setStatus(s);
    if (s === 'ready') clearCrumb(); // the creator got through loading: the launch is fine
    if (st) setStats(st);
    setError(e);
  }, []);

  const random = () => {
    const next = randomStylizedConfig(present.sex, (Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 1e9));
    commitConfig({ ...next, expression: present.expression, idleClip: present.idleClip });
  };

  const reset = () =>
    confirmAction({
      title: t('avatarCreator.ui.resetConfirm'),
      message: t('avatarCreator.ui.resetMessage'),
      confirmLabel: t('avatarCreator.ui.reset'),
      cancelLabel: t('avatarCreator.ui.cancel'),
      destructive: true,
      onConfirm: () => commitConfig(createStylizedConfig(present.sex)),
    });

  const save = async () => {
    const at = new Date().toISOString();
    const config = normalizeCreatorConfig({ ...present, updatedAt: at });
    const clean = cleanName(name);
    store.markSaved(config, clean, at);
    if (!userId) {
      showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.savedLocalSignedOut'));
      return;
    }
    setSaving(true);
    const r = await creatorConfigService.save({ userId, config, name: clean });
    setSaving(false);
    if (r.ok) {
      // profiles and rooms show the new look right away
      queryClient.setQueryData(creatorKeys.of(userId), { config, name: clean });
      showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.savedCloud'));
      if (required) setDone(true);
    }
    else if (r.error.code === 'not_available') showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.savedLocal'));
    else showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.saveFailed'));
  };

  const favourite = () => {
    const okay = store.addFavourite(present, cleanName(name), new Date().toISOString());
    showMessage(t('avatarCreator.ui.favourites'), okay ? t('avatarCreator.ui.favouriteAdded') : t('avatarCreator.ui.favouritesFull'));
  };

  const stageHeight = Math.round(height * 0.56);
  const focus = CATEGORY_FOCUS[category];
  const pickTab = (next: StylizedTab) => {
    setTab(next);
    setCategory(STYLIZED_TABS[next][0]);
  };

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { height: stageHeight }]}>
        <CreatorViewport key={viewportKey} ref={viewport} config={shown} focus={focus} clip={category === 'dance' ? avatarClip(present) : present.idleClip} background={theme.colors.surface} onStatus={onStatus} />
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
            <RoundButton icon="shuffle-outline" label={t('avatarCreator.ui.random')} onPress={random} />
            <RoundButton icon="refresh-outline" label={t('avatarCreator.ui.reset')} onPress={reset} />
            <Pressable accessibilityRole="button" accessibilityLabel={saving ? t('avatarCreator.ui.saving') : t('avatarCreator.ui.save')} onPress={() => void save()} disabled={saving} style={[styles.round, { backgroundColor: theme.colors.primary }]}>
              {saving ? <ActivityIndicator color={theme.colors.onPrimary} /> : <Icon name="checkmark" color={theme.colors.onPrimary} />}
            </Pressable>
          </View>
        </View>
        <View style={[styles.side, { top: insets.top + 64, height: Math.max(SIDE_MIN, stageHeight - insets.top - 64 - 52) }]} pointerEvents="box-none">
          <RoundButton icon="arrow-undo-outline" label={t('avatarCreator.ui.undo')} disabled={!canUndo(history)} onPress={() => setHistory(undo)} />
          <RoundButton icon="arrow-redo-outline" label={t('avatarCreator.ui.redo')} disabled={!canRedo(history)} onPress={() => setHistory(redo)} />
          <RoundButton icon="git-compare-outline" label={t('avatarCreator.ui.compare')} disabled={!store.saved} onPressIn={() => setComparing(true)} onPressOut={() => setComparing(false)} />
          <RoundButton icon="star-outline" label={t('avatarCreator.ui.favourite')} disabled={store.favourites.length >= MAX_FAVOURITES} onPress={favourite} />
          <RoundButton icon="add-outline" label={t('avatarCreator.ui.zoomIn')} onPress={() => viewport.current?.zoomBy(0.8)} />
          <RoundButton icon="remove-outline" label={t('avatarCreator.ui.zoomOut')} onPress={() => viewport.current?.zoomBy(1.25)} />
          <RoundButton
            icon="camera-outline"
            label={t('avatarCreator.ui.saveView')}
            onPress={() => {
              const o = viewport.current?.orbit();
              if (o) store.setSavedView(o);
            }}
          />
          <RoundButton icon="videocam-outline" label={t('avatarCreator.ui.restoreView')} disabled={!store.savedView} onPress={() => store.savedView && viewport.current?.setOrbit(store.savedView)} />
        </View>
        {status === 'ready' ? (
          <Text variant="caption" tone="secondary" style={[styles.hint, { top: insets.top + 60 }]} pointerEvents="none">
            {t('avatarCreator.ui.rotateHint')}
          </Text>
        ) : null}
        <View style={styles.views} pointerEvents="box-none">
          {VIEWS.map((v) => (
            <Pressable key={v.id} accessibilityRole="button" onPress={() => viewport.current?.showView(v.id)} style={styles.viewChip}>
              <Text variant="captionStrong">{v.label(t)}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.tabs}>
        <View style={styles.segment} accessibilityRole="tablist">
          {TAB_ORDER.map((id) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === tab }} onPress={() => pickTab(id)} style={[styles.segmentItem, id === tab && styles.segmentOn]}>
              <Text variant="bodyStrong" tone={id === tab ? 'onPrimary' : 'secondary'} numberOfLines={1}>
                {t(TAB_KEY[id])}
              </Text>
            </Pressable>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {STYLIZED_TABS[tab].map((c) => (
            <Pressable key={c} accessibilityRole="tab" accessibilityState={{ selected: c === category }} onPress={() => setCategory(c)} style={[styles.tab, c === category && styles.tabOn]}>
              <Icon name={CATEGORY_ICON[c]} tone={c === category ? 'accent' : 'secondary'} />
              <Text variant="caption" tone={c === category ? 'primary' : 'secondary'} numberOfLines={1}>
                {stylizedTabLabel(c)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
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
        <StylizedPanel category={category} config={preview ?? present} onPreview={setPreview} onCommit={commitConfig} />
        {category === 'skin' ? (
          <View style={styles.note}>
            <Text variant="captionStrong" tone="secondary">
              {t('avatarCreator.ui.favourites')}
            </Text>
            {store.favourites.length === 0 ? (
              <Text variant="caption" tone="secondary">
                {t('avatarCreator.ui.noFavourites')}
              </Text>
            ) : (
              <View style={styles.favRow}>
                {store.favourites.map((f, i) => (
                  <Chip key={f.id} icon="star" label={f.name || `${i + 1}`} onPress={() => commitConfig(asStylized(f.config))} />
                ))}
              </View>
            )}
            {store.favourites.length > 0 ? <Button label={t('avatarCreator.ui.removeFavourite')} variant="ghost" compact onPress={() => store.removeFavourite(store.favourites[store.favourites.length - 1]!.id)} /> : null}
            <Text variant="caption" tone="muted">
              {t('avatarCreator.stylized.fixedNote')}
            </Text>
            {stats ? (
              <Text variant="caption" tone="muted">
                {t('avatarCreator.ui.stats', { triangles: stats.triangles, items: stats.items })}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
