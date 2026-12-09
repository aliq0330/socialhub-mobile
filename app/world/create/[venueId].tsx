import { useLocalSearchParams } from 'expo-router';

import { WorldCreateRoomScreen } from '@/features';

export default function Route() {
  const { venueId } = useLocalSearchParams<{ venueId: string }>();
  return <WorldCreateRoomScreen venueId={venueId ?? ''} />;
}
