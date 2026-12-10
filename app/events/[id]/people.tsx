import { useLocalSearchParams } from 'expo-router';

import { EventPeopleScreen } from '@/features';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventPeopleScreen eventId={id ?? ''} />;
}
