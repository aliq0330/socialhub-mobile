import Constants from 'expo-constants';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { environmentIssues, isSupabaseConfigured, releaseInfo, supabaseConfig } from '@/core/config';
import {
  moduleDescription,
  moduleName,
  moduleRegistry,
  resetModulesToDefaults,
  setModuleEnabled,
  useContributions,
  useModuleStates,
  type ModuleState,
} from '@/core/modules';
import { useGlass, useStyles, useTheme, type GlassIntensity, type GlassSetting, type Theme } from '@/core/theme';
import { ActionMenu, Badge, Button, Icon, ListGroup, ListRow, NavBar, Notice, Screen, Segmented, Text, Toggle, type IconName } from '@/shared/components';
import { useSettingsStore, type ThemePreference } from '@/store/settingsStore';

import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, translate, useLanguage, useLanguageStore, useT } from '@/core/i18n';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', get label() { return translate('settings.settingsScreen.system'); } },
  { value: 'light', get label() { return translate('settings.settingsScreen.lightPreview'); } },
  { value: 'dark', get label() { return translate('settings.settingsScreen.dark'); } },
];

const GLASS_OPTIONS: { value: GlassSetting; label: string }[] = [
  { value: 'auto', get label() { return translate('settings.settingsScreen.glassAuto'); } },
  { value: 'on', get label() { return translate('settings.settingsScreen.glassOn'); } },
  { value: 'off', get label() { return translate('settings.settingsScreen.glassOff'); } },
];
const GLASS_INTENSITY_OPTIONS: { value: GlassIntensity; label: string }[] = [
  { value: 'soft', get label() { return translate('settings.settingsScreen.glassSoft'); } },
  { value: 'regular', get label() { return translate('settings.settingsScreen.glassRegular'); } },
  { value: 'strong', get label() { return translate('settings.settingsScreen.glassStrong'); } },
];

const STATUS_KEYS = { active: 'settings.status.active', preview: 'settings.status.preview', planned: 'settings.status.planned' } as const;

const createStyles = (t: Theme) => ({
  themeRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  moduleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  moduleBody: { flex: 1, gap: t.spacing.xs },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
});

function nameOf(id: string): string {
  const manifest = moduleRegistry.getManifest(id);
  return manifest ? moduleName(manifest) : id;
}

function toggleModule(id: string, enabled: boolean): void {
  const result = setModuleEnabled(id, enabled);
  if (result.ok || result.blockedBy.length === 0 || result.blockedBy.includes(id)) {
    if (!result.ok) Alert.alert(translate('settings.toggleModule.cannotChangeModule'), result.reason);
    return;
  }
  const names = result.blockedBy.map(nameOf).join(', ');
  const count = result.blockedBy.length;
  Alert.alert(
    translate(enabled ? 'settings.toggleModule.enableTitle' : 'settings.toggleModule.disableTitle', { name: nameOf(id) }),
    translate(enabled ? 'settings.toggleModule.enableBody' : 'settings.toggleModule.disableBody', { names, count }),
    [
      { text: translate('common.shared.cancel'), style: 'cancel' },
      {
        text: enabled ? translate('settings.toggleModule.enableAll') : translate('settings.toggleModule.disableAll'),
        style: enabled ? 'default' : 'destructive',
        onPress: () => {
          const cascaded = setModuleEnabled(id, enabled, { cascade: true });
          if (!cascaded.ok) Alert.alert(translate('settings.toggleModule.cannotChangeModule'), cascaded.reason);
        },
      },
    ],
  );
}

function ModuleRow({ state }: { state: ModuleState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { manifest, enabled, available } = state;
  const planned = manifest.status === 'planned';
  const deps = manifest.dependencies.map(nameOf);

  return (
    <View style={styles.moduleRow}>
      <Icon name={manifest.icon as IconName} size={22} color={available ? colors.textSecondary : colors.textMuted} />
      <View style={styles.moduleBody}>
        <Text variant="body">{moduleName(manifest)}</Text>
        <Text variant="caption" tone="secondary">
          {moduleDescription(manifest)}
        </Text>
        <View style={styles.badges}>
          <Badge label={t(STATUS_KEYS[manifest.status])} tone={planned ? 'neutral' : 'primary'} />
          {manifest.locked ? <Badge label={t('settings.moduleRow.core')} icon="lock-closed" /> : null}
          {manifest.requires?.nativeBuild ? <Badge label={t('settings.moduleRow.needsDevBuild')} tone="warning" /> : null}
          {manifest.requires?.backend ? <Badge label={t('settings.moduleRow.needsBackend')} tone="info" /> : null}
          {enabled && !available ? <Badge label={t('settings.moduleRow.missingDependency')} tone="danger" /> : null}
        </View>
        {deps.length > 0 ? (
          <Text variant="caption" tone="muted">
            {t('settings.moduleRow.requires', { modules: deps.join(', ') })}
          </Text>
        ) : null}
      </View>
      <Toggle
        value={enabled}
        disabled={manifest.locked || planned}
        onValueChange={(value) => toggleModule(manifest.id, value)}
        accessibilityLabel={t('settings.moduleRow.moduleSwitch', { name: moduleName(manifest) })}
      />
    </View>
  );
}

export function SettingsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const modules = useModuleStates();
  const header = useContributions('settingsHeader');
  const sections = useContributions('settingsSections');
  const footer = useContributions('settingsFooter');
  const themePreference = useSettingsStore((s) => s.themePreference);
  const analyticsEnabled = useSettingsStore((s) => s.analyticsEnabled);
  const setAnalyticsEnabled = useSettingsStore((s) => s.setAnalyticsEnabled);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);
  const glassSetting = useSettingsStore((s) => s.glassSetting);
  const setGlassSetting = useSettingsStore((s) => s.setGlassSetting);
  const glassIntensity = useSettingsStore((s) => s.glassIntensity);
  const setGlassIntensity = useSettingsStore((s) => s.setGlassIntensity);
  const nativeUi = useSettingsStore((s) => s.nativeUi);
  const setNativeUi = useSettingsStore((s) => s.setNativeUi);
  const glass = useGlass();
  const language = useLanguage();
  const chooseLanguage = useLanguageStore((s) => s.choose);
  const [pickLanguage, setPickLanguage] = useState(false);

  const backendLabel = isSupabaseConfigured
    ? t('settings.settingsScreen.supabaseConfigured')
    : supabaseConfig.configured === false && supabaseConfig.reason === 'secret-key-rejected'
      ? t('settings.settingsScreen.secretKeyRejected')
      : t('settings.settingsScreen.demoModeBackend');

  return (
    <Screen safeTop gap={20}>
      <NavBar />
      <Text variant="title" accessibilityRole="header">{t('navigation.rootStack.settings')}</Text>

      {header.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <ListGroup title={t('settings.settingsScreen.appearanceLanguage')}>
        <View style={styles.themeRow}>
          <Text variant="body">{t('settings.settingsScreen.theme')}</Text>
          <Segmented options={THEME_OPTIONS} value={themePreference} onChange={setThemePreference} accessibilityLabel={t('settings.settingsScreen.theme')} />
        </View>
        <View style={styles.themeRow}>
          <Text variant="body">{t('settings.settingsScreen.glass')}</Text>
          <Segmented options={GLASS_OPTIONS} value={glassSetting} onChange={setGlassSetting} accessibilityLabel={t('settings.settingsScreen.glass')} />
          <Text variant="caption" tone="secondary">
            {glass.mode === 'native' ? t('settings.settingsScreen.glassNowNative') : glass.mode === 'blur' ? t('settings.settingsScreen.glassNowBlur') : t('settings.settingsScreen.glassNowFlat')}
          </Text>
          {glass.mode !== 'flat' ? (
            <>
              <Text variant="body">{t('settings.settingsScreen.glassIntensity')}</Text>
              <Segmented options={GLASS_INTENSITY_OPTIONS} value={glassIntensity} onChange={setGlassIntensity} accessibilityLabel={t('settings.settingsScreen.glassIntensity')} />
            </>
          ) : null}
          <Text variant="caption" tone="muted">{t('settings.settingsScreen.glassHint')}</Text>
        </View>
        {Platform.OS === 'ios' ? (
          <ListRow
            title={t('settings.settingsScreen.nativeUi')}
            subtitle={t('settings.settingsScreen.nativeUiHint')}
            trailing={<Toggle value={nativeUi} onValueChange={setNativeUi} accessibilityLabel={t('settings.settingsScreen.nativeUi')} />}
          />
        ) : null}
        <ListRow title={t('settings.language.title')} value={LANGUAGE_NAMES[language]} onPress={() => setPickLanguage(true)} />
      </ListGroup>

      {sections.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <ListGroup title={t('settings.usageData.section')}>
        <ListRow
          title={t('settings.usageData.title')}
          subtitle={t('settings.usageData.hint')}
          chevron={false}
          trailing={<Toggle value={analyticsEnabled} onValueChange={setAnalyticsEnabled} accessibilityLabel={t('settings.usageData.title')} />}
        />
      </ListGroup>

      <View style={{ gap: 12 }}>
        <ListGroup title={t('settings.settingsScreen.features')}>
          {modules.map((state) => (
            <ModuleRow key={state.manifest.id} state={state} />
          ))}
        </ListGroup>
        <Button label={t('settings.settingsScreen.resetModulesDefaults')} variant="ghost" compact onPress={resetModulesToDefaults} />
      </View>

      <ListGroup title={t('settings.settingsScreen.about')}>
        <ListRow title={t('settings.settingsScreen.backend')} subtitle={backendLabel} />
        <ListRow
          title={t('settings.settingsScreen.version')}
          subtitle={
            Constants.expoConfig?.version
              ? releaseInfo.build
                ? t('settings.release.versionBuild', { version: Constants.expoConfig.version, build: releaseInfo.build })
                : Constants.expoConfig.version
              : t('settings.settingsScreen.unknownVersion')
          }
        />
        <ListRow title={t('settings.release.environment')} subtitle={t(`settings.release.env.${releaseInfo.env}`)} />
        <ListRow title={t('settings.settingsScreen.data')} subtitle={t('settings.settingsScreen.contentBuildDemoDataStored')} />
      </ListGroup>

      {environmentIssues.length > 0 ? (
        <Notice
          tone={environmentIssues.some((i) => i.severity === 'error') ? 'error' : 'warning'}
          title={t('settings.release.issuesTitle')}
          message={environmentIssues.map((i) => t(`settings.release.issue.${i.code}`)).join('\n')}
        />
      ) : null}

      {footer.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <ActionMenu
        visible={pickLanguage}
        title={t('settings.language.title')}
        onClose={() => setPickLanguage(false)}
        actions={SUPPORTED_LANGUAGES.map((code) => ({ key: code, label: LANGUAGE_NAMES[code], selected: language === code, onPress: () => chooseLanguage(code) }))}
      />
    </Screen>
  );
}
