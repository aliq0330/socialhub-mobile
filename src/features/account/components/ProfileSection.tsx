import { router } from 'expo-router';
import { View } from 'react-native';

import { Badge, Button, EmptyState, ErrorState, LoadingState } from '@/shared/components';

import { useAuthState } from '../hooks/useAuth';
import { useMyProfile } from '../hooks/useAccountData';

import { ProfileCard } from './ProfileCard';

/** The signed-in user's profile card, contributed to the Profile tab. */
export function ProfileSection() {
  const { status } = useAuthState();
  const query = useMyProfile();
  const demo = status === 'demo';

  if (query.isPending) return <LoadingState layout="list" count={1} />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  if (!query.data) {
    return (
      <EmptyState
        icon="person-outline"
        title="Profile not found"
        description="Your account exists but its profile could not be loaded."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  }
  const profile = query.data;

  return (
    <ProfileCard
      profile={profile}
      badges={demo ? <Badge label="Demo profile · not an account" icon="flask-outline" tone="warning" /> : null}
      actions={
        <View style={{ gap: 8 }}>
          <Button label="Edit profile" icon="create-outline" fullWidth onPress={() => router.push('/edit-profile')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="Public view" icon="eye-outline" variant="secondary" fullWidth compact onPress={() => router.push({ pathname: '/user/[username]', params: { username: profile.username } })} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Privacy" icon="shield-checkmark-outline" variant="secondary" fullWidth compact onPress={() => router.push('/privacy')} />
            </View>
          </View>
        </View>
      }
    />
  );
}
