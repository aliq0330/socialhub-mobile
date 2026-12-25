import { useLocalSearchParams } from 'expo-router';

import { NightfallScreen } from '@/features';

export default function Route() {
  const { page } = useLocalSearchParams<{ page?: string }>();
  return <NightfallScreen first={page} />;
}
