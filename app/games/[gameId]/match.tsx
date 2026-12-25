import { useLocalSearchParams } from 'expo-router';

import { QuickMatchScreen } from '@/features';

export default function Route() {
  const { gameId, stake, as } = useLocalSearchParams<{ gameId: string; stake?: string; as?: string }>();
  return <QuickMatchScreen gameId={gameId ?? ''} stake={stake} choice={as} key={gameId} />;
}
