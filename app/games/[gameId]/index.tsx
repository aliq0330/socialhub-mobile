import { useLocalSearchParams } from 'expo-router';

import { GameDetailScreen } from '@/features';

export default function Route() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  return <GameDetailScreen gameId={gameId ?? ''} />;
}
