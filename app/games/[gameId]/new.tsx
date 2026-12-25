import { useLocalSearchParams } from 'expo-router';

import { CreateGameRoomScreen } from '@/features';

export default function Route() {
  const { gameId, visibility, venue, stake, as } = useLocalSearchParams<{ gameId: string; visibility?: string; venue?: string; stake?: string; as?: string }>();
  return <CreateGameRoomScreen gameId={gameId ?? ''} visibility={visibility} venueRoomId={venue} stake={stake} choice={as} />;
}
