import { useLocalSearchParams } from 'expo-router';

import { WorldJoinRoomScreen } from '@/features';

export default function Route() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <WorldJoinRoomScreen roomId={roomId ?? ''} />;
}
