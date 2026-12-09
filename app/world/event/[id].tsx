import { useLocalSearchParams } from 'expo-router';

import { WorldEventDetailScreen } from '@/features';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WorldEventDetailScreen eventId={id ?? ''} />;
}
