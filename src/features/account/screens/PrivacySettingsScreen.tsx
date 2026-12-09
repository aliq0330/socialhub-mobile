import { useState } from 'react';
import { Switch, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Card, Chip, EmptyState, ErrorState, ListItem, LoadingState, Notice, Screen, SectionHeader, Text } from '@/shared/components';

import { usePrivacySettings, useUpdatePrivacySettings } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import type { MessagePolicy, PrivacySettings, ProfileVisibility } from '../types';

const VISIBILITY: { value: ProfileVisibility; label: string; hint: string }[] = [
  { value: 'public', label: 'Public', hint: 'Any signed-in user can open your profile.' },
  { value: 'friends', label: 'Friends', hint: 'Friends only. Friends are not built yet, so for now this hides your profile like Private.' },
  { value: 'private', label: 'Private', hint: 'Only you can see your profile.' },
];
const MESSAGES: { value: MessagePolicy; label: string }[] = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'friends', label: 'Friends' },
  { value: 'nobody', label: 'Nobody' },
];

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  gap: { gap: t.spacing.md },
});

export function PrivacySettingsScreen() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { status } = useAuthState();
  const query = usePrivacySettings();
  const update = useUpdatePrivacySettings();
  const [error, setError] = useState<string | null>(null);

  if (query.isPending) return <Screen scroll={false}><LoadingState layout="list" count={3} /></Screen>;
  if (query.isError) return <Screen scroll={false}><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></Screen>;
  if (!query.data) return <Screen scroll={false}><EmptyState icon="shield-outline" title="No privacy settings" description="Sign in to manage them." /></Screen>;
  const settings: PrivacySettings = query.data;

  const change = async (patch: Partial<Omit<PrivacySettings, 'updatedAt'>>) => {
    setError(null);
    try {
      await update.mutateAsync(patch);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The change could not be saved.');
    }
  };
  const hint = VISIBILITY.find((v) => v.value === settings.profileVisibility)?.hint;

  return (
    <Screen>
      {status === 'demo' ? <Notice tone="warning" title="Demo mode" message="These choices are kept in memory for this session only." /> : null}
      {error ? <Notice tone="error" message={error} /> : null}

      <View style={styles.gap}>
        <SectionHeader title="Who can see your profile" />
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
        <SectionHeader title="Activity and contact" />
        <Card>
          <ListItem
            title="Show when I am online"
            subtitle="Off by default."
            trailing={
              <Switch
                value={settings.showOnlineStatus}
                onValueChange={(value) => void change({ showOnlineStatus: value })}
                trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
                accessibilityLabel="Show when I am online"
              />
            }
          />
          <ListItem
            title="Allow friend requests"
            trailing={
              <Switch
                value={settings.allowFriendRequests}
                onValueChange={(value) => void change({ allowFriendRequests: value })}
                trackColor={{ true: colors.primary, false: colors.surfaceSecondary }}
                accessibilityLabel="Allow friend requests"
              />
            }
          />
        </Card>
        <Text variant="bodyStrong">Who can message me</Text>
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
          Friends, requests and messaging are not built yet. These choices are saved now and applied when those features arrive.
        </Text>
      </View>
    </Screen>
  );
}
