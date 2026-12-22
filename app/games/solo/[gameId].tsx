import { useLocalSearchParams } from 'expo-router';

import { PracticeScreen } from '@/features';

export default function Route() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  return <PracticeScreen gameId={gameId} />;
}
