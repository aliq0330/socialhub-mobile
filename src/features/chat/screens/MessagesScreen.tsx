import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { ConversationRow } from '../components/ConversationRow';
import { useConversations } from '../hooks/useConversations';
import { useT } from '@/core/i18n';

export function MessagesScreen() {
  const t = useT();
  const query = useConversations();
  return (
    <Screen
      title={t('common.shared.messages')}
      subtitle={t('messages.messagesScreen.chatsFriendsCommunities')}
      safeTop
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <DemoDataNotice message={t('messages.messagesScreen.demoConversationsSendingReceivingMessa')} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={4}
        emptyTitle={t('messages.messagesScreen.conversationsYet')}
        emptyDescription={t('messages.messagesScreen.startChatFriendShowUp')}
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
