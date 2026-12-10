import { useLocalSearchParams } from 'expo-router';

import { GameRoomScreen } from '@/features';

export default function Route() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <GameRoomScreen roomId={roomId ?? ''} key={roomId} />;
}
