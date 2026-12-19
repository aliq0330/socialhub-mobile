import { router } from 'expo-router';

import { Button, EmptyState, ErrorState, LoadingState, Screen } from '@/shared/components';

import { ProfileCard } from '../components/ProfileCard';
import { useMyProfile, useProfileByUsername } from '../hooks/useAccountData';
import { usePublicProfileSections } from '../publicProfileSections';
import { useT } from '@/core/i18n';

/**
 * Another person's public profile. A profile that does not exist and one that its owner keeps
 * private look the same on purpose, so privacy settings cannot be probed.
 */
export function PublicProfileScreen({ username }: { username: string }) {
  const t = useT();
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
          title={t('profile.publicProfileScreen.profileUnavailable')}
          description={t('profile.publicProfileScreen.profileDoesExistItsOwner')}
          actionLabel={t('profile.publicProfileScreen.goBack')}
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
        actions={isMine ? <Button label={t('common.shared.editProfile')} icon="create-outline" variant="secondary" fullWidth onPress={() => router.push('/edit-profile')} /> : null}
      />
      {/* Sections other modules add: relationship and friend count (friends), avatar (avatar). */}
      {sections.map(({ id, component: Section }) => (
        <Section key={id} userId={profile.id} username={profile.username} isMine={isMine} />
      ))}
    </Screen>
  );
}
