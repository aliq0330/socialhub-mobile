import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Chip, DemoDataNotice, IconButton, QueryBoundary, Screen, SearchField, Text } from '@/shared/components';

import { useCurrentUserId } from '@/features/account/public';
import { GuestGate } from '@/features/account/public';

import { ConversationMenu } from '../components/ConversationMenu';
import { ConversationRow } from '../components/ConversationRow';
import { chatKeys, useConversations, useInboxSync } from '../hooks/chatQueries';
import { chatServices, isDemoChat } from '../services';
import type { ConversationState } from '../services/chatService';
import type { Conversation, ConversationFilter } from '../types';

type View_ = ConversationFilter | 'archived';
const FILTERS: View_[] = ['all', 'unread', 'direct', 'groups', 'archived'];

/** The Messages tab: conversation list with filters and search, plus entry points for new chats and notifications. */
function MessagesScreenContent() {
  const t = useT();
  const router = useRouter();
  const me = useCurrentUserId();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<View_>('all');
  const [menu, setMenu] = useState<Conversation | null>(null);
  const [term, setTerm] = useState('');
  const query = useConversations(filter === 'archived' ? 'all' : filter, filter === 'archived');
  useInboxSync();

  const labels: Record<View_, string> = {
    all: t('messages.list.filterAll'), unread: t('messages.list.filterUnread'), direct: t('messages.list.filterDirect'), groups: t('messages.list.filterGroups'), archived: t('messages.list.showArchived'),
  };
  const change = (c: Conversation, state: ConversationState) => {
    void chatServices.chat.setState(c.id, state).then(() => queryClient.invalidateQueries({ queryKey: chatKeys.conversationsAll() }));
  };
  const needle = term.trim().toLowerCase();
  const filtered = useMemo(
    () => ({ ...query, data: query.data?.filter((c) => (filter !== 'archived' || c.archivedAt !== null) && (!needle || c.title.toLowerCase().includes(needle) || (c.lastMessagePreview ?? '').toLowerCase().includes(needle))) }),
    [query, needle, filter],
  );

  return (
    <Screen safeTop refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
            {t('common.shared.messages')}
          </Text>
          <IconButton icon="bell" label={t('messages.list.openNotifications')} onPress={() => router.push(ROUTES.chatNotifications)} />
          <IconButton icon="pen" variant="solid" label={t('messages.list.newChat')} onPress={() => router.push(ROUTES.chatNew)} />
        </View>
        {isDemoChat ? <DemoDataNotice message={t('messages.messagesScreen.demoConversationsSendingReceivingMessa')} /> : null}
        <SearchField value={term} onChangeText={setTerm} placeholder={t('messages.list.searchPlaceholder')} height={44} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {FILTERS.map((f) => (
            <Chip key={f} label={labels[f]} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>
      </View>
      <QueryBoundary
        query={filtered}
        loadingLayout="list"
        loadingCount={4}
        emptyTitle={filter === 'all' && !needle ? t('messages.messagesScreen.conversationsYet') : t('messages.list.nothingHere')}
        emptyDescription={filter === 'all' && !needle ? t('messages.messagesScreen.startChatFriendShowUp') : t('messages.list.nothingHereText')}
        emptyIcon="messages"
      >
        {(conversations) => (
          <View style={{ marginTop: -16 }}>
            {conversations.map((conversation) => (
              <ConversationRow key={conversation.id} conversation={conversation} me={me} onPress={() => router.push(ROUTES.chat(conversation.id))} onLongPress={() => setMenu(conversation)} />
            ))}
          </View>
        )}
      </QueryBoundary>
      <ConversationMenu conversation={menu} onClose={() => setMenu(null)} onChange={change} />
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
