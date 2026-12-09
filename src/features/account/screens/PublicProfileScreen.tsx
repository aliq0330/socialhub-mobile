import { router } from 'expo-router';

import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, Text } from '@/shared/components';

import { ProfileCard } from '../components/ProfileCard';
import { useMyProfile, useProfileByUsername } from '../hooks/useAccountData';
import { usePublicProfileSections } from '../publicProfileSections';

/**
 * Another person's public profile. A profile that does not exist and one that its owner keeps
 * private look the same on purpose, so privacy settings cannot be probed.
 */
function PlaceholderCard() {
  return (
    <Card>
      <Text variant="subheading">Events and badges</Text>
      <Text variant="caption" tone="secondary">
        Events this person joined and badges they earned will appear here once those features are live.
      </Text>
    </Card>
  );
}

export function PublicProfileScreen({ username }: { username: string }) {
  const query = useProfileByUsername(username);
  const mine = useMyProfile().data;
  const sections = usePublicProfileSections();

  if (query.isPending) return <Screen scroll={false}><LoadingState layout="list" count={1} /></Screen>;
  if (query.isError) return <Screen scroll={false}><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></Screen>;
  if (!query.data) {
    return (
      <Screen scroll={false}>
        <EmptyState
          icon="lock-closed-outline"
          title="Profile unavailable"
          description="This profile does not exist, or its owner keeps it private."
          actionLabel="Go back"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </Screen>
    );
  }
  const profile = query.data;
  const isMine = mine?.id === profile.id;

  return (
    <Screen>
      <ProfileCard
        profile={profile}
        actions={isMine ? <Button label="Edit profile" icon="create-outline" variant="secondary" fullWidth onPress={() => router.push('/edit-profile')} /> : null}
      />
      {/* Sections other modules add: relationship and friend count (friends), avatar (avatar). */}
      {sections.map(({ id, component: Section }) => (
        <Section key={id} userId={profile.id} username={profile.username} isMine={isMine} />
      ))}
      {/* Reserved, extensible area. Nothing here is faked: it is empty until those features exist. */}
      <PlaceholderCard />
    </Screen>
  );
}
