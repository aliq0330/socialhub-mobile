import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { ConversationRow } from '../components/ConversationRow';
import { useConversations } from '../hooks/useConversations';

export function MessagesScreen() {
  const query = useConversations();
  return (
    <Screen
      title="Messages"
      subtitle="Chats with friends and communities"
      safeTop
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <DemoDataNotice message="Demo conversations. Sending and receiving messages needs the backend." />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={4}
        emptyTitle="No conversations yet"
        emptyDescription="Start a chat with a friend and it will show up here."
        emptyIcon="chatbubbles-outline"
      >
        {(conversations) => (
          <>
            {conversations.map((conversation) => (
              <ConversationRow key={conversation.id} conversation={conversation} />
            ))}
          </>
        )}
      </QueryBoundary>
    </Screen>
  );
}
