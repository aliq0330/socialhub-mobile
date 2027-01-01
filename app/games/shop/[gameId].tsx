import { useLocalSearchParams } from 'expo-router';

import { GameShopScreen } from '@/features';

export default function Route() {
  const { gameId, tab, item } = useLocalSearchParams<{ gameId: string; tab?: string; item?: string }>();
  return <GameShopScreen gameId={gameId ?? ''} tab={tab} itemId={item} />;
}
