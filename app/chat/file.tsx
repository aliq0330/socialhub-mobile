import { useLocalSearchParams } from 'expo-router';

import { ChatFileScreen } from '@/features';

export default function ChatFileRoute() {
  const { chat, seq, from, closed } = useLocalSearchParams<{ chat?: string; seq?: string; from?: string; closed?: string }>();
  return <ChatFileScreen conversationId={chat ?? ''} seq={Number(seq) || 0} fromShared={from === 'shared'} closed={closed === '1'} />;
}
