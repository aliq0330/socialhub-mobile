import { useLocalSearchParams } from 'expo-router';

import { JoinGroupScreen } from '@/features';

export default function JoinGroupRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <JoinGroupScreen token={token ?? ''} />;
}
