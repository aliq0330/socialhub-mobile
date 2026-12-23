import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Chip, DemoDataNotice, IconButton, Notice, QueryBoundary, Screen, SearchField } from '@/shared/components';

import { useCurrentUserId } from '@/features/account/public';
import { GuestGate } from '@/features/account/public';

import { ConversationMenu } from '../components/ConversationMenu';
import { ConversationRow } from '../components/ConversationRow';
import { NowRow } from '../components/NowRow';
import { refreshInbox, useConversations, useInboxCounts } from '../hooks/chatQueries';
import { chatServices, isDemoChat } from '../services';
import type { ConversationState } from '../services/chatService';
import type { Conversation, ConversationFilter } from '../types';

type View_ = ConversationFilter | 'archived';
/** The four chips of the design first ("requests" opens the friend requests), the other filters after them. */
const FILTERS: (View_ | 'requests')[] = ['all', 'unread', 'groups', 'requests', 'direct', 'archived'];

/** The Messages tab: who is where right now, then the conversations. */
function MessagesScreenContent() {
  const t = useT();
  const router = useRouter();
  const me = useCurrentUserId();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<View_>('all');
  const [menu, setMenu] = useState<Conversation | null>(null);
  const [term, setTerm] = useState('');
  const query = useConversations(filter === 'archived' ? 'all' : filter, filter === 'archived');
  const requests = useInboxCounts().data?.friendRequests ?? 0;
  const [problem, setProblem] = useState<string | null>(null);

  const labels: Record<View_ | 'requests', string> = {
    all: t('messages.list.filterAll'), unread: t('messages.list.filterUnread'), direct: t('messages.list.filterDirect'), groups: t('messages.list.filterGroups'), archived: t('messages.list.showArchived'), requests: requests > 0 ? t('messages.list.filterRequestsCount', { count: requests }) : t('messages.list.filterRequests'),
  };
  const change = (c: Conversation, state: ConversationState) => {
    setProblem(null);
    void chatServices.chat.setState(c.id, state).then((r) => (r.ok ? refreshInbox(queryClient) : setProblem(r.error.message)));
  };
  const markRead = (c: Conversation) => {
    setProblem(null);
    void chatServices.chat.markRead(c.id, c.lastMessageSeq ?? 0).then((r) => (r.ok ? refreshInbox(queryClient) : setProblem(r.error.message)));
  };
  const openWith = async (userId: string) => {
    setProblem(null);
    const r = await chatServices.chat.startDirect(userId);
    if (r.ok) router.push(ROUTES.chat(r.value));
    else setProblem(r.error.message);
  };
  const needle = term.trim().toLowerCase();
  const filtered = useMemo(
    () => ({ ...query, data: query.data?.filter((c) => (filter !== 'archived' || c.archivedAt !== null) && (!needle || c.title.toLowerCase().includes(needle) || (c.lastMessagePreview ?? '').toLowerCase().includes(needle))) }),
    [query, needle, filter],
  );

  return (
    <Screen
      safeTop
      gap={12}
      title={t('common.shared.messages')}
      headerRight={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon="people" label={t('common.shared.friends')} onPress={() => router.push(ROUTES.friends)} />
          <IconButton icon="pen" variant="solid" label={t('messages.list.newChat')} onPress={() => router.push(ROUTES.chatNew)} />
        </View>
      }
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {isDemoChat ? <DemoDataNotice message={t('messages.messagesScreen.demoConversationsSendingReceivingMessa')} /> : null}
      {problem ? <Notice tone="error" message={problem} /> : null}
      <SearchField value={term} onChangeText={setTerm} placeholder={t('messages.list.searchPlaceholder')} />
      <NowRow onPress={(userId) => void openWith(userId)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {FILTERS.map((f) => (
          <Chip key={f} label={labels[f]} selected={filter === f} onPress={() => (f === 'requests' ? router.push(`${ROUTES.friends}?tab=requests`) : setFilter(f))} />
        ))}
      </ScrollView>
      <QueryBoundary
        query={filtered}
        loadingLayout="list"
        loadingCount={4}
        emptyTitle={filter === 'all' && !needle ? t('messages.messagesScreen.conversationsYet') : t('messages.list.nothingHere')}
        emptyDescription={filter === 'all' && !needle ? t('messages.messagesScreen.startChatFriendShowUp') : t('messages.list.nothingHereText')}
        emptyIcon="messages"
      >
        {(conversations) => (
          <View style={{ gap: 4 }}>
            {conversations.map((conversation) => (
              <ConversationRow key={conversation.id} conversation={conversation} me={me} onPress={() => router.push(ROUTES.chat(conversation.id))} onLongPress={() => setMenu(conversation)} />
            ))}
          </View>
        )}
      </QueryBoundary>
      <ConversationMenu conversation={menu} onClose={() => setMenu(null)} onRead={markRead} onChange={change} />
    </Screen>
  );
}

/** A guest (browsing without an account) is asked to sign in instead. */
export function MessagesScreen() {
  return (
    <GuestGate>
      <MessagesScreenContent />
    </GuestGate>
  );
}
