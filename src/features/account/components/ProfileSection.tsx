import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useContributions } from '@/core/modules';
import { Badge, Button, EmptyState, ErrorState, IconButton, ListGroup, LoadingState, ProfileHead, StatStrip } from '@/shared/components';

import { useMyProfile } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';

/**
 * The signed-in user's block on the Profile tab: photo, name and bio, badges (`profileBadges`) and a strip of numbers (`profileStats`) other
 * modules fill, and the two ways to change how I look.
 */
export function ProfileSection() {
  const t = useT();
  const { status } = useAuthState();
  const query = useMyProfile();
  const stats = useContributions('profileStats');
  const badges = useContributions('profileBadges');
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
      <ProfileHead
        userId={profile.id}
        name={profile.displayName ?? profile.username}
        photo={profile.avatarUrl}
        line={profile.bio}
        changeLabel={t('profile.photoEditor.changeProfilePhoto')}
        onChangePhoto={() => router.push(ROUTES.editProfile)}
      >
        {demo ? <Badge label={t('profile.profileSection.demoProfileAccount')} icon="flask" tone="warning" /> : null}
        {badges.map(({ id, component: Mark }) => (
          <Mark key={id} />
        ))}
      </ProfileHead>

      {stats.length > 0 ? (
        <StatStrip>
          {stats.map(({ id, component: Stat }) => (
            <Stat key={id} />
          ))}
        </StatStrip>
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
