import { useLocalSearchParams } from 'expo-router';

import { ChatGameScreen } from '@/features';

export default function Route() {
  const { messageId, watch } = useLocalSearchParams<{ messageId: string; watch?: string }>();
  return <ChatGameScreen messageId={messageId ?? ''} watch={watch} key={`${messageId}:${watch ?? ''}`} />;
}
