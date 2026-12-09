import { useLocalSearchParams } from 'expo-router';

import { ChatSearchScreen } from '@/features';

export default function ChatSearchRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatSearchScreen conversationId={id ?? ''} />;
}
