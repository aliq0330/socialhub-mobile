import { useLocalSearchParams } from 'expo-router';

import { GroupInfoScreen } from '@/features';

export default function ChatInfoRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupInfoScreen conversationId={id ?? ''} />;
}
