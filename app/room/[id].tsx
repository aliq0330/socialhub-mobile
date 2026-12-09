import { useLocalSearchParams } from 'expo-router';

import { RoomDetailsScreen } from '@/features';

export default function RoomRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RoomDetailsScreen roomId={id ?? ''} />;
}
