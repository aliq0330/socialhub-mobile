import { useLocalSearchParams } from 'expo-router';

import { RacingLeaderboardScreen } from '@/features';

export default function Route() {
  const { track, laps, mode, tab } = useLocalSearchParams<{ track?: string; laps?: string; mode?: string; tab?: string }>();
  return <RacingLeaderboardScreen initial={{ track, laps, mode }} initialTab={tab} />;
}
