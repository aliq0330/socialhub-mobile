import { useLocalSearchParams } from 'expo-router';

import { RewardsLeaderboardScreen } from '@/features';

export default function Route() {
  const { scope } = useLocalSearchParams<{ scope?: string }>();
  return <RewardsLeaderboardScreen initialScope={scope} />;
}
