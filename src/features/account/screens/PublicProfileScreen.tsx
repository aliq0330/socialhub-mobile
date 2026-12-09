import { router } from 'expo-router';

import { Button, EmptyState, ErrorState, LoadingState, Screen } from '@/shared/components';

import { ProfileCard } from '../components/ProfileCard';
import { useMyProfile, useProfileByUsername } from '../hooks/useAccountData';

/**
 * Another person's public profile. A profile that does not exist and one that its owner keeps
 * private look the same on purpose, so privacy settings cannot be probed.
 */
export function PublicProfileScreen({ username }: { username: string }) {
  const query = useProfileByUsername(username);
  const mine = useMyProfile().data;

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
    </Screen>
  );
}
