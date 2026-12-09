import { useLocalSearchParams } from 'expo-router';

import { JoinCommunityScreen } from '@/features';

export default function JoinCommunityRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <JoinCommunityScreen token={token ?? ''} />;
}
