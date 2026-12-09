import { useState } from 'react';
import { Switch, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Card, Chip, EmptyState, ErrorState, ListItem, LoadingState, Notice, Screen, SectionHeader, Text } from '@/shared/components';

import { usePrivacySettings, useUpdatePrivacySettings } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import type { MessagePolicy, PrivacySettings, ProfileVisibility } from '../types';
import { translate, useT } from '@/core/i18n';

const VISIBILITY: { value: ProfileVisibility; label: string; hint: string }[] = [
  { value: 'public', get label() { return translate('common.shared.public'); }, get hint() { return translate('settings.privacySettingsScreen.anySignedUserOpenProfile'); } },
  { value: 'friends', get label() { return translate('common.shared.friends'); }, get hint() { return translate('settings.privacySettingsScreen.friendsOnlyFriendsBuiltYet'); } },
  { value: 'private', get label() { return translate('settings.privacySettingsScreen.private'); }, get hint() { return translate('settings.privacySettingsScreen.onlySeeProfile'); } },
];
const MESSAGES: { value: MessagePolicy; label: string }[] = [
  { value: 'everyone', get label() { return translate('settings.privacySettingsScreen.everyone'); } },
  { value: 'friends', get label() { return translate('common.shared.friends'); } },
  { value: 'nobody', get label() { return translate('settings.privacySettingsScreen.nobody'); } },
];

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  gap: { gap: t.spacing.md },
});

export function PrivacySettingsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { status } = useAuthState();
  const query = usePrivacySettings();
  const update = useUpdatePrivacySettings();
  const [error, setError] = useState<string | null>(null);

  if (query.isPending) return <Screen scroll={false}><LoadingState layout="list" count={3} /></Screen>;
  if (query.isError) return <Screen scroll={false}><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></Screen>;
  if (!query.data) return <Screen scroll={false}><EmptyState icon="shield-outline" title={t('settings.privacySettingsScreen.privacySettings')} description={t('settings.privacySettingsScreen.signManageThem')} /></Screen>;
  const settings: PrivacySettings = query.data;

  const change = async (patch: Partial<Omit<PrivacySettings, 'updatedAt'>>) => {
    setError(null);
    try {
      await update.mutateAsync(patch);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('settings.privacySettingsScreen.changeCouldSaved'));
    }
  };
  const hint = VISIBILITY.find((v) => v.value === settings.profileVisibility)?.hint;

  return (
    <Screen>
      {status === 'demo' ? <Notice tone="warning" title={t('common.shared.demoMode')} message={t('settings.privacySettingsScreen.theseChoicesKeptMemorySession')} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}

      <View style={styles.gap}>
        <SectionHeader title={t('settings.privacySettingsScreen.whoSeeProfile')} />
        <View style={styles.chips}>
          {VISIBILITY.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={settings.profileVisibility === option.value}
              onPress={() => void change({ profileVisibility: option.value })}
            />
          ))}
        </View>
        {hint ? <Text variant="caption" tone="secondary">{hint}</Text> : null}
      </View>

      <View style={styles.gap}>
        <SectionHeader title={t('settings.privacySettingsScreen.activityContact')} />
        <Card>
          <ListItem
            title={t('settings.privacySettingsScreen.showWhenIAmOnline')}
            subtitle={t('settings.privacySettingsScreen.offDefault')}
            trailing={
              <Switch
                value={settings.showOnlineStatus}
                onValueChange={(value) => void change({ showOnlineStatus: value })}
                trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
                accessibilityLabel={t('settings.privacySettingsScreen.showWhenIAmOnline')}
              />
            }
          />
          <ListItem
            title={t('settings.privacySettingsScreen.allowFriendRequests')}
            trailing={
              <Switch
                value={settings.allowFriendRequests}
                onValueChange={(value) => void change({ allowFriendRequests: value })}
                trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
                accessibilityLabel={t('settings.privacySettingsScreen.allowFriendRequests')}
              />
            }
          />
        </Card>
        <Text variant="bodyStrong">{t('settings.privacySettingsScreen.whoMessageMe')}</Text>
        <View style={styles.chips}>
          {MESSAGES.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={settings.allowMessages === option.value}
              onPress={() => void change({ allowMessages: option.value })}
            />
          ))}
        </View>
        <Text variant="caption" tone="muted">
          {t('settings.privacySettingsScreen.friendsRequestsMessagingBuiltYet')}</Text>
      </View>
    </Screen>
  );
}
