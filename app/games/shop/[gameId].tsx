import { useLocalSearchParams } from 'expo-router';

import { GameShopScreen } from '@/features';

export default function Route() {
  const { gameId, tab } = useLocalSearchParams<{ gameId: string; tab?: string }>();
  return <GameShopScreen gameId={gameId ?? ''} tab={tab} />;
}
