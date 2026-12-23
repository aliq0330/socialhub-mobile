import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { translate, useT } from '@/core/i18n';
import { Avatar, Badge, Card, Icon, ListGroup, ListRow, Notice, Sheet, Text, Toggle } from '@/shared/components';

import { useMyProfile, useUpdateUserSettings, useUserSettings } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';
import type { NotificationPreferences } from '../types';

/** The kinds that are not on the settings page itself; they open from the "notifications" row. */
const MORE_ROWS: { key: keyof NotificationPreferences; title: string }[] = [
  { key: 'groups', get title() { return translate('settings.settingsSections.groups'); } },
  { key: 'communities', get title() { return translate('settings.settingsSections.communities'); } },
  { key: 'mentions', get title() { return translate('settings.settingsSections.mentions'); } },
  { key: 'friendRequests', get title() { return translate('settings.settingsSections.friendRequests'); } },
  { key: 'venueInvites', get title() { return translate('settings.settingsSections.venueInvites'); } },
  { key: 'gameInvites', get title() { return translate('settings.settingsSections.gameInvites'); } },
  { key: 'posts', get title() { return translate('settings.settingsSections.posts'); } },
  { key: 'rewards', get title() { return translate('settings.settingsSections.rewards'); } },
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

/** Settings, top: who is signed in (avatar, name, e-mail). Opens "edit profile". */
export function AccountSettingsSection() {
  const t = useT();
  const { status, session } = useAuthState();
  const profile = useMyProfile().data;
  const demo = status === 'demo';
  const name = profile ? (profile.displayName ?? profile.username) : t('settings.accountSettingsSection.account2');
  const who = demo ? t('settings.accountSettingsSection.demoProfileAccount') : (session?.user.email ?? t('settings.accountSettingsSection.signed'));

  return (
    <Card padded={false} onPress={() => router.push(ROUTES.editProfile)} accessibilityLabel={t('common.shared.editProfile')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <Avatar name={name} uri={profile?.avatarUrl ?? null} userId={profile?.id} size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1, fontSize: 15 }}>{name}</Text>
            {demo ? <Badge label={t('settings.accountSettingsSection.demo')} tone="warning" /> : session?.user.emailConfirmed ? null : <Badge label={t('settings.accountSettingsSection.unverified')} tone="warning" />}
          </View>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{who}</Text>
        </View>
        <Icon name="chevron-right" size={18} tone="secondary" />
      </View>
    </Card>
  );
}

/** Settings, the privacy row of the link list. */
export function PrivacySettingsRow() {
  const t = useT();
  return <ListRow icon="lock" title={t('common.shared.privacy')} onPress={() => router.push(ROUTES.privacy)} />;
}

/** Settings, bottom: sign out (or leave demo mode) and delete the account. */
export function SignOutSection() {
  const t = useT();
  const { status } = useAuthState();
  const demo = status === 'demo';
  return (
    <ListGroup>
      <ListRow icon="chevron-left" title={demo ? t('settings.accountSettingsSection.leaveDemoMode') : t('settings.accountSettingsSection.signOut')} onPress={() => confirmSignOut(demo)} />
      {status === 'signedIn' ? <ListRow icon="close" danger title={t('profile.deleteAccount.title')} onPress={() => router.push(ROUTES.deleteAccount)} /> : null}
    </ListGroup>
  );
}

/** Settings → Notifications: the master switch (off = the others rest too), messages and event reminders; the other kinds behind the last row. */
export function NotificationSettingsSection() {
  const t = useT();
  const { status } = useAuthState();
  const query = useUserSettings();
  const update = useUpdateUserSettings();
  const [more, setMore] = useState(false);
  if (status === 'loading' || query.isPending) return null;
  if (query.isError || !query.data) {
    return <Notice tone="error" message={t('settings.notificationSettingsSection.couldLoadNotificationPreferences')} />;
  }
  const prefs = query.data.notificationPreferences;
  const toggle = (key: keyof NotificationPreferences, title: string) => (
    <Toggle disabled={key !== 'push' && !prefs.push} value={prefs[key]} onValueChange={(value) => update.mutate({ notificationPreferences: { ...prefs, [key]: value } })} accessibilityLabel={title} />
  );
  const all = t('settings.notificationSettingsSection.notifications');

  return (
    <>
      {update.isError ? <Notice tone="error" message={update.error.message} /> : null}
      <ListGroup title={all}>
        <ListRow icon="bell" title={all} trailing={toggle('push', all)} />
        <ListRow icon="mail" title={t('settings.notificationSettingsSection.messages')} trailing={toggle('messages', t('settings.notificationSettingsSection.messages'))} />
        <ListRow icon="calendar" title={t('settings.notificationSettingsSection.eventReminders')} trailing={toggle('eventReminders', t('settings.notificationSettingsSection.eventReminders'))} />
        <ListRow icon="settings-outline" title={t('settings.notificationSettingsSection.other')} onPress={() => setMore(true)} />
      </ListGroup>

      <Sheet scroll visible={more} title={t('settings.notificationSettingsSection.other')} onClose={() => setMore(false)}>
        <View style={{ gap: 8 }}>
          <ListGroup>
            {MORE_ROWS.map((row) => (
              <ListRow key={row.key} title={row.title} trailing={toggle(row.key, row.title)} />
            ))}
          </ListGroup>
          <Text variant="caption" tone="muted" style={{ paddingHorizontal: 4 }}>
            {status === 'demo' ? t('settings.notificationSettingsSection.demoModeKeptMemoryOnly') : t('settings.notificationSettingsSection.savedAccount')}
          </Text>
        </View>
      </Sheet>
    </>
  );
}
