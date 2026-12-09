import { router } from 'expo-router';
import { View } from 'react-native';

import { Badge, Button, EmptyState, ErrorState, LoadingState } from '@/shared/components';

import { useAuthState } from '../hooks/useAuth';
import { useMyProfile } from '../hooks/useAccountData';

import { ProfileCard } from './ProfileCard';
import { useT } from '@/core/i18n';

/** The signed-in user's profile card, contributed to the Profile tab. */
export function ProfileSection() {
  const t = useT();
  const { status } = useAuthState();
  const query = useMyProfile();
  const demo = status === 'demo';

  if (query.isPending) return <LoadingState layout="list" count={1} />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  if (!query.data) {
    return (
      <EmptyState
        icon="person-outline"
        title={t('common.shared.profileFound')}
        description={t('profile.profileSection.accountExistsButItsProfile')}
        actionLabel={t('common.shared.tryAgain')}
        onAction={() => void query.refetch()}
      />
    );
  }
  const profile = query.data;

  return (
    <ProfileCard
      profile={profile}
      badges={demo ? <Badge label={t('profile.profileSection.demoProfileAccount')} icon="flask-outline" tone="warning" /> : null}
      actions={
        <View style={{ gap: 8 }}>
          <Button label={t('common.shared.editProfile')} icon="create-outline" fullWidth onPress={() => router.push('/edit-profile')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={t('profile.profileSection.publicView')} icon="eye-outline" variant="secondary" fullWidth compact onPress={() => router.push({ pathname: '/user/[username]', params: { username: profile.username } })} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('common.shared.privacy')} icon="shield-checkmark-outline" variant="secondary" fullWidth compact onPress={() => router.push('/privacy')} />
            </View>
          </View>
        </View>
      }
    />
  );
}
