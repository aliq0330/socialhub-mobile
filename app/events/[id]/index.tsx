import { useLocalSearchParams } from 'expo-router';

import { EventDetailScreen } from '@/features';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventDetailScreen eventId={id ?? ''} />;
}
