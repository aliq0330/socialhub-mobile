import { useLocalSearchParams } from 'expo-router';

import { VenueDetailScreen } from '@/features';

export default function VenueRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <VenueDetailScreen venueTypeId={id ?? ''} />;
}
