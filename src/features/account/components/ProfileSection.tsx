import { router } from 'expo-router';
import { View } from 'react-native';

import { useContributions } from '@/core/modules';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Badge, Button, EmptyState, ErrorState, LoadingState, Text } from '@/shared/components';
import { ROUTES } from '@/core/config';

import { useAuthState } from '../hooks/useAuth';
import { useMyProfile } from '../hooks/useAccountData';

/**
 * The signed-in user's block on the Profile tab: name with badges, handle and bio, a row of stats other modules fill
 * (`profileStats`), and the two main buttons.
 */
export function ProfileSection() {
  const t = useT();
  const { colors } = useTheme();
  const { status } = useAuthState();
  const query = useMyProfile();
  const badges = useContributions('profileBadges');
  const stats = useContributions('profileStats');
  const demo = status === 'demo';

  if (query.isPending) return <LoadingState layout="list" count={1} />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  if (!query.data) {
    return (
      <EmptyState
        icon="profile"
        title={t('common.shared.profileFound')}
        description={t('profile.profileSection.accountExistsButItsProfile')}
        actionLabel={t('common.shared.tryAgain')}
        onAction={() => void query.refetch()}
      />
    );
  }
  const profile = query.data;
  const name = profile.displayName ?? profile.username;

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Text variant="title" accessibilityRole="header" style={{ flexShrink: 1 }} numberOfLines={2}>
            {name}
          </Text>
          {badges.map(({ id, component: B }) => (
            <B key={id} />
          ))}
          {demo ? <Badge label={t('profile.profileSection.demoProfileAccount')} icon="flask" tone="warning" /> : null}
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {profile.bio ? `@${profile.username} · ${profile.bio}` : `@${profile.username}`}
        </Text>
      </View>

      {stats.length > 0 ? (
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 12 }}>
          {stats.map(({ id, component: Stat }, i) => (
            <View key={id} style={{ flex: 1, flexDirection: 'row', paddingLeft: i === 0 ? 0 : 16, borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: colors.border }}>
              <Stat />
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button label={t('common.shared.editProfile')} variant="secondary" fullWidth onPress={() => router.push(ROUTES.editProfile)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('profile.profileSection.rewards')} variant="ghost" fullWidth onPress={() => router.push(ROUTES.rewards)} />
        </View>
      </View>
    </View>
  );
}
