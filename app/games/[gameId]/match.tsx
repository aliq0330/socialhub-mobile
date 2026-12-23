import { useLocalSearchParams } from 'expo-router';

import { QuickMatchScreen } from '@/features';

export default function Route() {
  const { gameId, stake } = useLocalSearchParams<{ gameId: string; stake?: string }>();
  return <QuickMatchScreen gameId={gameId ?? ''} stake={stake} key={gameId} />;
}
