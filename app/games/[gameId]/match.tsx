import { useLocalSearchParams } from 'expo-router';

import { QuickMatchScreen } from '@/features';

export default function Route() {
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  return <QuickMatchScreen gameId={gameId ?? ''} key={gameId} />;
}
