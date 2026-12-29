import Constants from 'expo-constants';
import { Alert, View } from 'react-native';

import { environmentIssues, isSupabaseConfigured, releaseInfo, supabaseConfig } from '@/core/config';
import { translate, useT } from '@/core/i18n';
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
import { Badge, Button, Icon, ListGroup, ListRow, Notice, Screen, Text, Toggle, type IconName } from '@/shared/components';
import { useSettingsStore } from '@/store/settingsStore';

const STATUS_KEYS = { active: 'settings.status.active', preview: 'settings.status.preview', planned: 'settings.status.planned' } as const;

const createStyles = (t: Theme) => ({
  moduleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingVertical: 12 },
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
  const { manifest, enabled, available, unavailableReason } = state;
  const planned = manifest.status === 'planned';
  const deps = manifest.dependencies.map(nameOf);

  return (
    <View style={styles.moduleRow}>
      <Icon name={manifest.icon as IconName} size={22} color={available ? colors.textSecondary : colors.textMuted} />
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
          {unavailableReason?.code === 'switched-off' ? <Badge label={t('common.appGate.featureOffTitle')} tone="warning" /> : enabled && !available ? <Badge label={t('settings.moduleRow.missingDependency')} tone="danger" /> : null}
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

/** Settings → Features: switch modules on and off; 3D quality, usage data and what this build is. */
export function FeaturesScreen() {
  const t = useT();
  const modules = useModuleStates();
  const advanced = useContributions('settingsAdvanced');
  const analyticsEnabled = useSettingsStore((s) => s.analyticsEnabled);
  const setAnalyticsEnabled = useSettingsStore((s) => s.setAnalyticsEnabled);

  const backendLabel = isSupabaseConfigured
    ? t('settings.settingsScreen.supabaseConfigured')
    : supabaseConfig.configured === false && supabaseConfig.reason === 'secret-key-rejected'
      ? t('settings.settingsScreen.secretKeyRejected')
      : t('settings.settingsScreen.demoModeBackend');

  return (
    <Screen gap={12}>
      {environmentIssues.length > 0 ? (
        <Notice
          tone={environmentIssues.some((i) => i.severity === 'error') ? 'error' : 'warning'}
          title={t('settings.release.issuesTitle')}
          message={environmentIssues.map((i) => t(`settings.release.issue.${i.code}`)).join('\n')}
        />
      ) : null}

      <ListGroup>
        {/* a planned module is not in the app yet: nothing to switch */}
        {modules.filter((m) => m.manifest.status !== 'planned').map((state) => (
          <ModuleRow key={state.manifest.id} state={state} />
        ))}
      </ListGroup>
      <Button label={t('settings.settingsScreen.resetModulesDefaults')} variant="ghost" compact onPress={resetModulesToDefaults} />

      {advanced.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}

      <ListGroup title={t('settings.usageData.section')}>
        <ListRow
          title={t('settings.usageData.title')}
          subtitle={t('settings.usageData.hint')}
          trailing={<Toggle value={analyticsEnabled} onValueChange={setAnalyticsEnabled} accessibilityLabel={t('settings.usageData.title')} />}
        />
      </ListGroup>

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
    </Screen>
  );
}
