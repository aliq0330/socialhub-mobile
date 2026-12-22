import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useContributions } from '@/core/modules';
import { Badge, Button, EmptyState, ErrorState, IconButton, ListGroup, LoadingState, Text } from '@/shared/components';

import { useMyProfile } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';

/**
 * The signed-in user's block on the Profile tab: name and bio, a row of numbers other modules fill (`profileStats`),
 * and the two ways to change how I look.
 */
export function ProfileSection() {
  const t = useT();
  const { status } = useAuthState();
  const query = useMyProfile();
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

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={2} style={{ letterSpacing: -1.4 }}>
          {profile.displayName ?? profile.username}
        </Text>
        {profile.bio ? (
          <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={3}>
            {profile.bio}
          </Text>
        ) : null}
        {demo ? <Badge label={t('profile.profileSection.demoProfileAccount')} icon="flask" tone="warning" /> : null}
      </View>

      {stats.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stats.map(({ id, component: Stat }) => (
            <Stat key={id} />
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Button label={t('profile.profileSection.changeLook')} flex onPress={() => router.push(ROUTES.avatarCreator)} />
        <IconButton icon="pen" label={t('common.shared.editProfile')} size={56} onPress={() => router.push(ROUTES.editProfile)} />
      </View>
    </View>
  );
}

/** The list under my room: the rows other modules add (rewards, friends, gifts). */
export function ProfileLinksSection() {
  const links = useContributions('profileLinks');
  if (links.length === 0) return null;
  return (
    <ListGroup>
      {links.map(({ id, component: Row }) => (
        <Row key={id} />
      ))}
    </ListGroup>
  );
}
