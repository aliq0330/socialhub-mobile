import { useLocalSearchParams } from 'expo-router';

import { SubwayLeaderboardScreen } from '@/features';

export default function Route() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  return <SubwayLeaderboardScreen initialMode={mode} />;
}
