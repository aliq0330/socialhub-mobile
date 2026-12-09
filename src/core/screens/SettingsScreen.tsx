import Constants from 'expo-constants';
import { Alert, Switch, View } from 'react-native';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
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
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Button, Card, Chip, Icon, ListItem, Screen, SectionHeader, Text, type IconName } from '@/shared/components';
import { useSettingsStore, type ThemePreference } from '@/store/settingsStore';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, translate, useLanguage, useLanguageStore, useT } from '@/core/i18n';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: IconName }[] = [
  { value: 'dark', get label() { return translate('settings.settingsScreen.dark'); }, icon: 'moon' },
  { value: 'light', get label() { return translate('settings.settingsScreen.lightPreview'); }, icon: 'sunny' },
  { value: 'system', get label() { return translate('settings.settingsScreen.system'); }, icon: 'phone-portrait-outline' },
];

const STATUS_KEYS = { active: 'settings.status.active', preview: 'settings.status.preview', planned: 'settings.status.planned' } as const;

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  moduleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, paddingVertical: t.spacing.md },
  moduleBody: { flex: 1, gap: t.spacing.xs },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
  divider: { height: 1, backgroundColor: t.colors.border },
  note: { marginBottom: t.spacing.md },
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
      <Icon name={manifest.icon as IconName} size={24} color={available ? colors.primary : colors.textMuted} />
      <View style={styles.moduleBody}>
        <Text variant="bodyStrong">{moduleName(manifest)}</Text>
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
      <Switch
        value={enabled}
        disabled={manifest.locked || planned}
        onValueChange={(value) => toggleModule(manifest.id, value)}
        trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
        accessibilityLabel={t('settings.moduleRow.moduleSwitch', { name: moduleName(manifest) })}
      />
    </View>
  );
}

export function SettingsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const modules = useModuleStates();
  const sections = useContributions('settingsSections');
  const themePreference = useSettingsStore((s) => s.themePreference);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);
  const language = useLanguage();
  const chooseLanguage = useLanguageStore((s) => s.choose);

  const backendLabel = isSupabaseConfigured
    ? t('settings.settingsScreen.supabaseConfigured')
    : supabaseConfig.configured === false && supabaseConfig.reason === 'secret-key-rejected'
      ? t('settings.settingsScreen.secretKeyRejected')
      : t('settings.settingsScreen.demoModeBackend');

  return (
    <Screen>
      {sections.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <View>
        <SectionHeader title={t('settings.language.title')} subtitle={t('settings.language.subtitle')} />
        <View style={styles.chips}>
          {SUPPORTED_LANGUAGES.map((code) => (
            <Chip
              key={code}
              label={LANGUAGE_NAMES[code]}
              icon="language-outline"
              selected={language === code}
              onPress={() => chooseLanguage(code)}
            />
          ))}
        </View>
      </View>

      <View>
        <SectionHeader title={t('common.shared.appearance')} />
        <View style={styles.chips}>
          {THEME_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              icon={option.icon}
              selected={themePreference === option.value}
              onPress={() => setThemePreference(option.value)}
            />
          ))}
        </View>
      </View>

      <View>
        <SectionHeader title={t('settings.settingsScreen.modules')} subtitle={t('settings.settingsScreen.turnFeaturesOffDependenciesEnforced')} />
        <Card>
          {modules.map((state, index) => (
            <View key={state.manifest.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <ModuleRow state={state} />
            </View>
          ))}
        </Card>
        <View style={{ marginTop: 12 }}>
          <Button label={t('settings.settingsScreen.resetModulesDefaults')} variant="ghost" compact onPress={resetModulesToDefaults} />
        </View>
      </View>

      <View>
        <SectionHeader title={t('settings.settingsScreen.about')} />
        <Card>
          <ListItem title={t('settings.settingsScreen.backend')} subtitle={backendLabel} />
          <ListItem title={t('settings.settingsScreen.version')} subtitle={Constants.expoConfig?.version ?? t('settings.settingsScreen.unknownVersion')} />
          <ListItem title={t('settings.settingsScreen.data')} subtitle={t('settings.settingsScreen.contentBuildDemoDataStored')} />
        </Card>
      </View>
    </Screen>
  );
}
