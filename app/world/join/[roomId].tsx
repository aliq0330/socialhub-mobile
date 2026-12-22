import { useLocalSearchParams } from 'expo-router';

import { WorldJoinRoomScreen } from '@/features';

export default function Route() {
  const { roomId, wait } = useLocalSearchParams<{ roomId: string; wait?: string }>();
  return <WorldJoinRoomScreen roomId={roomId ?? ''} wait={wait === '1'} />;
}
