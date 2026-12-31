import { useLocalSearchParams } from 'expo-router';

import { GameStatsOfScreen } from '@/features';

export default function Route() {
  const { gameId, user } = useLocalSearchParams<{ gameId: string; user?: string }>();
  return <GameStatsOfScreen gameId={gameId ?? ''} userId={user || null} />;
}
