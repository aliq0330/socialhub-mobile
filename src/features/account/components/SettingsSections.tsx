import { router } from 'expo-router';
import { Alert, Switch, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Badge, Button, Card, ListItem, Notice, SectionHeader, Text } from '@/shared/components';

import { useMyProfile, useUpdateUserSettings, useUserSettings } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';
import type { NotificationPreferences } from '../types';

const NOTIFICATION_ROWS: { key: keyof NotificationPreferences; title: string; subtitle: string }[] = [
  { key: 'push', title: 'Push notifications', subtitle: 'Alerts on your device.' },
  { key: 'email', title: 'Email', subtitle: 'Occasional emails about your account.' },
  { key: 'mentions', title: 'Mentions', subtitle: 'When someone mentions you.' },
  { key: 'friendRequests', title: 'Friend requests', subtitle: 'When someone wants to connect.' },
  { key: 'venueInvites', title: 'Venue invites', subtitle: 'When you are invited to a virtual place.' },
];

function confirmSignOut(demo: boolean): void {
  Alert.alert(demo ? 'Leave demo mode?' : 'Sign out?', demo ? 'You will return to the welcome screen.' : 'You will need to sign in again.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: demo ? 'Leave' : 'Sign out',
      style: 'destructive',
      onPress: () => {
        void authController.signOut().then((result) => {
          if (!result.ok) Alert.alert('Could not sign out', result.error.message);
        });
      },
    },
  ]);
}

/** Settings → Account: identity, shortcuts and sign out. */
export function AccountSettingsSection() {
  const { status, session } = useAuthState();
  const profile = useMyProfile().data;
  const demo = status === 'demo';

  return (
    <View>
      <SectionHeader title="Account" />
      <Card>
        <ListItem
          title={profile ? (profile.displayName ?? profile.username) : 'Your account'}
          subtitle={demo ? 'Demo profile · not an account' : (session?.user.email ?? 'Signed in')}
          trailing={
            demo ? (
              <Badge label="Demo" icon="flask-outline" tone="warning" />
            ) : session?.user.emailConfirmed ? (
              <Badge label="Verified" icon="checkmark-circle" tone="primary" />
            ) : (
              <Badge label="Unverified" tone="warning" />
            )
          }
        />
        <ListItem title="Edit profile" subtitle="Name, username, bio and photos" onPress={() => router.push('/edit-profile')} />
        <ListItem title="Privacy" subtitle="Who can see and contact you" onPress={() => router.push('/privacy')} />
      </Card>
      <View style={{ marginTop: 12 }}>
        <Button label={demo ? 'Leave demo mode' : 'Sign out'} icon="log-out-outline" variant="secondary" fullWidth onPress={() => confirmSignOut(demo)} />
      </View>
    </View>
  );
}

/** Settings → Notifications: preferences are stored per account; delivery is not built yet. */
export function NotificationSettingsSection() {
  const { colors } = useTheme();
  const { status } = useAuthState();
  const query = useUserSettings();
  const update = useUpdateUserSettings();
  if (status === 'loading' || query.isPending) return null;
  if (query.isError || !query.data) {
    return (
      <View>
        <SectionHeader title="Notifications" />
        <Notice tone="error" message="Could not load your notification preferences." />
      </View>
    );
  }
  const prefs = query.data.notificationPreferences;

  return (
    <View>
      <SectionHeader title="Notifications" subtitle={status === 'demo' ? 'Demo mode: kept in memory only' : 'Saved to your account'} />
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
        Preferences are stored, but no notifications are sent yet. Language: English (more languages later).
      </Text>
    </View>
  );
}
