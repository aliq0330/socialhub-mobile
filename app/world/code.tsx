import { useLocalSearchParams } from 'expo-router';

import { WorldCodeJoinScreen } from '@/features';

export default function Route() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  return <WorldCodeJoinScreen code={c ?? ''} />;
}
