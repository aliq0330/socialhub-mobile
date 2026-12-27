import { useLocalSearchParams } from 'expo-router';

import { TogetherScreen } from '@/features';

export default function Route() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <TogetherScreen userId={userId ?? ''} />;
}
