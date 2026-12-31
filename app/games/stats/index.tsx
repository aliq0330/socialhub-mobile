import { useLocalSearchParams } from 'expo-router';

import { GameStatsScreen } from '@/features';

export default function Route() {
  const { user } = useLocalSearchParams<{ user?: string }>();
  return <GameStatsScreen userId={user || null} />;
}
