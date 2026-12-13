import { useLocalSearchParams } from 'expo-router';

import { GameCareerScreen } from '@/features';

export default function Route() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  return <GameCareerScreen gameId={gameId ?? ''} />;
}
