import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, Icon, ListGroup, ListRow, Notice, Text, Toggle } from '@/shared/components';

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

const createStyles = (t: Theme) => ({
  profile: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, padding: 14 },
  body: { flex: 1, minWidth: 0 },
  stack: { gap: 8 },
});

/** Settings, top: the profile card (avatar, name, e-mail · edit hint). Opens "edit profile". */
export function AccountSettingsSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { status, session } = useAuthState();
  const profile = useMyProfile().data;
  const demo = status === 'demo';
  const name = profile ? (profile.displayName ?? profile.username) : t('settings.accountSettingsSection.account2');
  const who = demo ? t('settings.accountSettingsSection.demoProfileAccount') : (session?.user.email ?? t('settings.accountSettingsSection.signed'));

  return (
    <View>
      <Card padded={false} onPress={() => router.push('/edit-profile')} accessibilityLabel={t('common.shared.editProfile')}>
        <View style={styles.profile}>
          <Avatar name={name} uri={profile?.avatarUrl ?? null} size={54} />
          <View style={styles.body}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text variant="subheading" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
              {demo ? <Badge label={t('settings.accountSettingsSection.demo')} tone="warning" /> : session?.user.emailConfirmed ? null : <Badge label={t('settings.accountSettingsSection.unverified')} tone="warning" />}
            </View>
            <Text variant="caption" tone="muted" numberOfLines={1}>{t('settings.accountSettingsSection.profileHint', { who })}</Text>
          </View>
          <Icon name="chevron-right" size={20} tone="muted" />
        </View>
      </Card>
    </View>
  );
}

/** Settings, "Privacy" group: opens the privacy screen. */
export function PrivacySettingsSection() {
  const t = useT();
  const { status } = useAuthState();
  return (
    <ListGroup title={t('settings.accountSettingsSection.privacyTitle')}>
        <ListRow title={t('common.shared.privacy')} subtitle={t('settings.accountSettingsSection.whoSeeContact')} onPress={() => router.push('/privacy')} />
        {status === 'signedIn' ? (
          <ListRow icon="trash" danger title={t('profile.deleteAccount.title')} subtitle={t('profile.deleteAccount.rowHint')} onPress={() => router.push('/delete-account')} />
        ) : null}
    </ListGroup>
  );
}

/** Settings, bottom: sign out (or leave demo mode). */
export function SignOutSection() {
  const t = useT();
  const { status } = useAuthState();
  const demo = status === 'demo';
  return <Button label={demo ? t('settings.accountSettingsSection.leaveDemoMode') : t('settings.accountSettingsSection.signOut')} variant="ghost" fullWidth onPress={() => confirmSignOut(demo)} />;
}

/** Settings → Notifications: preferences are stored per account; delivery is not built yet. */
export function NotificationSettingsSection() {
  const t = useT();
  const { status } = useAuthState();
  const query = useUserSettings();
  const update = useUpdateUserSettings();
  if (status === 'loading' || query.isPending) return null;
  if (query.isError || !query.data) {
    return <Notice tone="error" message={t('settings.notificationSettingsSection.couldLoadNotificationPreferences')} />;
  }
  const prefs = query.data.notificationPreferences;

  return (
    <View style={{ gap: 8 }}>
      <ListGroup title={t('settings.notificationSettingsSection.notifications')}>
        {NOTIFICATION_ROWS.map((row) => (
          <ListRow
            key={row.key}
            title={row.title}
            subtitle={row.subtitle}
            trailing={<Toggle value={prefs[row.key]} onValueChange={(value) => update.mutate({ notificationPreferences: { ...prefs, [row.key]: value } })} accessibilityLabel={row.title} />}
          />
        ))}
      </ListGroup>
      <Text variant="caption" tone="muted" style={{ paddingHorizontal: 4 }}>
        {status === 'demo' ? t('settings.notificationSettingsSection.demoModeKeptMemoryOnly') : t('settings.notificationSettingsSection.savedAccount')} {t('settings.notificationSettingsSection.preferencesStoredButNotificationsSent')}
      </Text>
    </View>
  );
}
