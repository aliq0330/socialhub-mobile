import { useLocalSearchParams } from 'expo-router';

import { WorldJoinRoomScreen } from '@/features';

export default function Route() {
  const { roomId, watch, v } = useLocalSearchParams<{ roomId: string; watch?: string; v?: string }>();
  return <WorldJoinRoomScreen roomId={roomId ?? ''} watch={watch === '1'} venueId={v} />;
}
