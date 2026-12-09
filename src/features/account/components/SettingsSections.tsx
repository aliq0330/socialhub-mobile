import { router } from 'expo-router';
import { Alert, Switch, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Badge, Button, Card, ListItem, Notice, SectionHeader, Text } from '@/shared/components';

import { useMyProfile, useUpdateUserSettings, useUserSettings } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';
import type { NotificationPreferences } from '../types';
import { useT, translate } from '@/core/i18n';

const NOTIFICATION_ROWS: { key: keyof NotificationPreferences; title: string; subtitle: string }[] = [
  { key: 'push', get title() { return translate('settings.settingsSections.pushNotifications'); }, get subtitle() { return translate('settings.settingsSections.alertsDevice'); } },
  { key: 'email', get title() { return translate('common.shared.email'); }, get subtitle() { return translate('settings.settingsSections.occasionalEmailsAboutAccount'); } },
  { key: 'mentions', get title() { return translate('settings.settingsSections.mentions'); }, get subtitle() { return translate('settings.settingsSections.whenSomeoneMentions'); } },
  { key: 'friendRequests', get title() { return translate('settings.settingsSections.friendRequests'); }, get subtitle() { return translate('settings.settingsSections.whenSomeoneWantsConnect'); } },
  { key: 'venueInvites', get title() { return translate('settings.settingsSections.venueInvites'); }, get subtitle() { return translate('settings.settingsSections.whenInvitedVirtualPlace'); } },
];

function confirmSignOut(demo: boolean): void {
  Alert.alert(demo ? translate('settings.confirmSignOut.leaveDemoMode') : translate('settings.confirmSignOut.signOut'), demo ? translate('settings.confirmSignOut.returnWelcomeScreen') : translate('settings.confirmSignOut.needSignAgain'), [
    { text: translate('common.shared.cancel'), style: 'cancel' },
    {
      text: demo ? translate('settings.confirmSignOut.leave') : translate('settings.confirmSignOut.signOut2'),
      style: 'destructive',
      onPress: () => {
        void authController.signOut().then((result) => {
          if (!result.ok) Alert.alert(translate('settings.confirmSignOut.couldSignOut'), result.error.message);
        });
      },
    },
  ]);
}

/** Settings → Account: identity, shortcuts and sign out. */
export function AccountSettingsSection() {
  const t = useT();
  const { status, session } = useAuthState();
  const profile = useMyProfile().data;
  const demo = status === 'demo';

  return (
    <View>
      <SectionHeader title={t('settings.accountSettingsSection.account')} />
      <Card>
        <ListItem
          title={profile ? (profile.displayName ?? profile.username) : t('settings.accountSettingsSection.account2')}
          subtitle={demo ? t('settings.accountSettingsSection.demoProfileAccount') : (session?.user.email ?? t('settings.accountSettingsSection.signed'))}
          trailing={
            demo ? (
              <Badge label={t('settings.accountSettingsSection.demo')} icon="flask-outline" tone="warning" />
            ) : session?.user.emailConfirmed ? (
              <Badge label={t('settings.accountSettingsSection.verified')} icon="checkmark-circle" tone="primary" />
            ) : (
              <Badge label={t('settings.accountSettingsSection.unverified')} tone="warning" />
            )
          }
        />
        <ListItem title={t('common.shared.editProfile')} subtitle={t('settings.accountSettingsSection.nameUsernameBioPhotos')} onPress={() => router.push('/edit-profile')} />
        <ListItem title={t('common.shared.privacy')} subtitle={t('settings.accountSettingsSection.whoSeeContact')} onPress={() => router.push('/privacy')} />
      </Card>
      <View style={{ marginTop: 12 }}>
        <Button label={demo ? t('settings.accountSettingsSection.leaveDemoMode') : t('settings.accountSettingsSection.signOut')} icon="log-out-outline" variant="secondary" fullWidth onPress={() => confirmSignOut(demo)} />
      </View>
    </View>
  );
}

/** Settings → Notifications: preferences are stored per account; delivery is not built yet. */
export function NotificationSettingsSection() {
  const t = useT();
  const { colors } = useTheme();
  const { status } = useAuthState();
  const query = useUserSettings();
  const update = useUpdateUserSettings();
  if (status === 'loading' || query.isPending) return null;
  if (query.isError || !query.data) {
    return (
      <View>
        <SectionHeader title={t('settings.notificationSettingsSection.notifications')} />
        <Notice tone="error" message={t('settings.notificationSettingsSection.couldLoadNotificationPreferences')} />
      </View>
    );
  }
  const prefs = query.data.notificationPreferences;

  return (
    <View>
      <SectionHeader title={t('settings.notificationSettingsSection.notifications')} subtitle={status === 'demo' ? t('settings.notificationSettingsSection.demoModeKeptMemoryOnly') : t('settings.notificationSettingsSection.savedAccount')} />
      <Card>
        {NOTIFICATION_ROWS.map((row) => (
          <ListItem
            key={row.key}
            title={row.title}
            subtitle={row.subtitle}
            trailing={
              <Switch
                value={prefs[row.key]}
                onValueChange={(value) => update.mutate({ notificationPreferences: { ...prefs, [row.key]: value } })}
                trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
                accessibilityLabel={row.title}
              />
            }
          />
        ))}
      </Card>
      <Text variant="caption" tone="muted" style={{ marginTop: 8 }}>
        {t('settings.notificationSettingsSection.preferencesStoredButNotificationsSent')}</Text>
    </View>
  );
}
