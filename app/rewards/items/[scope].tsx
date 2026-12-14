import { useLocalSearchParams } from 'expo-router';

import { GameItemsScreen } from '@/features';

export default function Route() {
  const { scope } = useLocalSearchParams<{ scope: string }>();
  return <GameItemsScreen scope={scope ?? 'global'} />;
}
