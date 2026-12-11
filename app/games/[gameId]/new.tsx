import { useLocalSearchParams } from 'expo-router';

import { CreateGameRoomScreen } from '@/features';

export default function Route() {
  const { gameId, visibility, venue } = useLocalSearchParams<{ gameId: string; visibility?: string; venue?: string }>();
  return <CreateGameRoomScreen gameId={gameId ?? ''} visibility={visibility} venueRoomId={venue} />;
}
