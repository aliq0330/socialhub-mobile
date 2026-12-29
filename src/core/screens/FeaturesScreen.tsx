import Constants from 'expo-constants';

import { environmentIssues, isSupabaseConfigured, releaseInfo, supabaseConfig } from '@/core/config';
import { useT } from '@/core/i18n';
import { useContributions } from '@/core/modules';
import { ListGroup, ListRow, Notice, Screen, Toggle } from '@/shared/components';
import { useSettingsStore } from '@/store/settingsStore';

/** Settings → Features: 3D quality, usage data and what this build is. Features are switched for everyone, in the staff panel (`/admin/features`). */
export function FeaturesScreen() {
  const t = useT();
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
