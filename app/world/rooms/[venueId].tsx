import { useLocalSearchParams } from 'expo-router';

import { WorldRoomsScreen } from '@/features';

export default function Route() {
  const { venueId } = useLocalSearchParams<{ venueId: string }>();
  return <WorldRoomsScreen venueId={venueId ?? ''} />;
}
