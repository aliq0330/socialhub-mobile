import { useLocalSearchParams } from 'expo-router';

import { VenueRoomScreen } from '@/features';

export default function VenueRoomRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <VenueRoomScreen roomId={roomId ?? ''} />;
}
