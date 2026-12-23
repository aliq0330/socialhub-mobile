import { useLocalSearchParams } from 'expo-router';

import { ChatInfoScreen } from '@/features';

export default function ChatInfoRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatInfoScreen conversationId={id ?? ''} />;
}
