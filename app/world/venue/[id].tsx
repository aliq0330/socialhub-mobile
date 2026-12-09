import { useLocalSearchParams } from 'expo-router';

import { WorldVenueScreen } from '@/features';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WorldVenueScreen venueId={id ?? ''} />;
}
