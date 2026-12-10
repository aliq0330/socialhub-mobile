import { useLocalSearchParams } from 'expo-router';

import { CreateGameRoomScreen } from '@/features';

export default function Route() {
  const { gameId, visibility } = useLocalSearchParams<{ gameId: string; visibility?: string }>();
  return <CreateGameRoomScreen gameId={gameId ?? ''} visibility={visibility} />;
}
