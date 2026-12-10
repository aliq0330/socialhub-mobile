import { useLocalSearchParams } from 'expo-router';

import { EventFormScreen } from '@/features';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventFormScreen eventId={id ?? ''} />;
}
