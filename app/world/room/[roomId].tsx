import { useLocalSearchParams } from 'expo-router';

import { WorldScreen } from '@/features';

export default function Route() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <WorldScreen roomId={roomId ?? ''} />;
}
