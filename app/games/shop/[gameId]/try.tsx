import { useLocalSearchParams } from 'expo-router';

import { FittingRoomScreen } from '@/features';

export default function Route() {
  const { gameId, item } = useLocalSearchParams<{ gameId: string; item?: string }>();
  return <FittingRoomScreen gameId={gameId ?? ''} itemId={item} />;
}
