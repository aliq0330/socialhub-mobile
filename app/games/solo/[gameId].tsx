import { useLocalSearchParams } from 'expo-router';

import { PracticeScreen } from '@/features';

export default function Route() {
  const { gameId, now } = useLocalSearchParams<{ gameId: string; now?: string }>();
  return <PracticeScreen gameId={gameId} atOnce={now === '1'} />;
}
