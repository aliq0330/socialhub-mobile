import { useLocalSearchParams } from 'expo-router';

import { GameResultScreen } from '@/features';

export default function Route() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  return <GameResultScreen sessionId={sessionId ?? ''} />;
}
