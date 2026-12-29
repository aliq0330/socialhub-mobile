import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Chip, DemoDataNotice, IconButton, LoadMore, Notice, QueryBoundary, Screen, SearchField, SwipeRow } from '@/shared/components';

import { useSettled } from '@/shared/paging';

import { useCurrentUserId } from '@/features/account/public';
import { GuestGate } from '@/features/account/public';
import { useBlockUser, useUnblockUser } from '@/features/friends';

import { ConversationMenu } from '../components/ConversationMenu';
import { ConversationRow } from '../components/ConversationRow';
import { NowRow } from '../components/NowRow';
import { chatChanged, chatDeleted, emptied, stateChange, useConversations, useInboxCounts } from '../hooks/chatQueries';
import { chatServices, isDemoChat } from '../services';
import { isUnread } from '../domain/unread';
import type { ConversationState } from '../services/chatService';
import type { Conversation, ConversationView } from '../types';

/** The four chips of the design first ("requests" opens the friend requests), the other filters after them. */
const FILTERS: (ConversationView | 'requests')[] = ['all', 'unread', 'groups', 'requests', 'direct', 'archived'];

/** The Messages tab: who is where right now, then the conversations. */
function MessagesScreenContent() {
  const t = useT();
  const router = useRouter();
  const me = useCurrentUserId();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ConversationView>('all');
  const [menu, setMenu] = useState<Conversation | null>(null);
  const [term, setTerm] = useState('');
  const query = useConversations(filter, useSettled(term));
  const requests = useInboxCounts().data?.friendRequests ?? 0;
  const [problem, setProblem] = useState<string | null>(null);
  const block = useBlockUser();
  const unblock = useUnblockUser();

  const labels: Record<ConversationView | 'requests', string> = {
    all: t('messages.list.filterAll'), unread: t('messages.list.filterUnread'), direct: t('messages.list.filterDirect'), groups: t('messages.list.filterGroups'), archived: t('messages.list.showArchived'), requests: requests > 0 ? t('messages.list.filterRequestsCount', { count: requests }) : t('messages.list.filterRequests'),
  };
  const change = (c: Conversation, state: ConversationState) => {
    setProblem(null);
    void chatServices.chat.setState(c.id, state).then((r) => (r.ok ? chatChanged(queryClient, c.id, stateChange(state)) : setProblem(r.error.message)));
  };
  const setRead = (c: Conversation, read: boolean) => {
    setProblem(null);
    void (read ? chatServices.chat.markRead(c.id, c.lastMessageSeq ?? 0) : chatServices.chat.markUnread(c.id)).then((r) =>
      r.ok ? chatChanged(queryClient, c.id, read ? { unreadCount: 0, markedUnread: false } : { markedUnread: true }) : setProblem(r.error.message),
    );
  };
  const clear = (c: Conversation, remove: boolean) => {
    setProblem(null);
    void chatServices.chat.clear(c.id, remove).then((r) => {
      if (!r.ok) setProblem(r.error.message);
      else if (remove) chatDeleted(queryClient, c.id);
      else chatChanged(queryClient, c.id, emptied(c));
    });
  };
  const ask = (title: string, text: string, yes: string, act: () => void) =>
    Alert.alert(title, text, [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: yes, style: 'destructive', onPress: act },
    ]);
  const askClear = (c: Conversation, remove: boolean) =>
    remove
      ? ask(t('messages.list.deleteTitle', { name: c.title }), t('messages.list.deleteText'), t('messages.list.delete'), () => clear(c, true))
      : ask(t('messages.list.clearTitle', { name: c.title }), t('messages.list.clearText'), t('messages.list.clear'), () => clear(c, false));
  const setBlocked = (c: Conversation, on: boolean) => {
    if (!c.otherUserId) return;
    setProblem(null);
    (on ? block : unblock).mutate(c.otherUserId, { onSuccess: () => chatChanged(queryClient, c.id, { blocked: on }), onError: (e) => setProblem(e.message) });
  };
  const askBlock = (c: Conversation, on: boolean) =>
    on ? ask(t('messages.person.blockTitle', { name: c.title }), t('messages.person.blockText'), t('messages.person.block'), () => setBlocked(c, true)) : setBlocked(c, false);
  const openWith = async (userId: string) => {
    setProblem(null);
    const r = await chatServices.chat.startDirect(userId);
    if (r.ok) router.push(ROUTES.chat(r.value));
    else setProblem(r.error.message);
  };
  const needle = term.trim();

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
        query={query}
        loadingLayout="list"
        loadingCount={4}
        emptyTitle={filter === 'all' && !needle ? t('messages.messagesScreen.conversationsYet') : t('messages.list.nothingHere')}
        emptyDescription={filter === 'all' && !needle ? t('messages.messagesScreen.startChatFriendShowUp') : t('messages.list.nothingHereText')}
        emptyIcon="messages"
      >
        {(conversations) => (
          <GestureHandlerRootView style={{ gap: 4 }}>
            {conversations.map((conversation) => (
              <SwipeRow
                key={conversation.id}
                left={[
                  { key: 'read', strong: true, icon: isUnread(conversation) ? 'check' : 'mail', label: isUnread(conversation) ? t('messages.list.swipeRead') : t('messages.list.swipeUnread'), onPress: () => setRead(conversation, isUnread(conversation)) },
                  { key: 'pin', icon: 'pin-outline', label: conversation.isPinned ? t('messages.list.swipeUnpin') : t('messages.list.swipePin'), onPress: () => change(conversation, { pinned: !conversation.isPinned }) },
                ]}
                right={[
                  { key: 'more', icon: 'more', label: t('messages.list.swipeMore'), onPress: () => setMenu(conversation) },
                  { key: 'archive', strong: true, icon: 'archive-outline', label: conversation.archivedAt ? t('messages.list.swipeUnarchive') : t('messages.list.archive'), onPress: () => change(conversation, { archived: conversation.archivedAt === null }) },
                ]}
              >
                {(tap) => <ConversationRow conversation={conversation} me={me} onPress={tap(() => router.push(ROUTES.chat(conversation.id)))} onLongPress={tap(() => setMenu(conversation))} />}
              </SwipeRow>
            ))}
            <LoadMore query={query} />
          </GestureHandlerRootView>
        )}
      </QueryBoundary>
      <ConversationMenu conversation={menu} onClose={() => setMenu(null)} onRead={setRead} onChange={change} onClear={askClear} onBlock={askBlock} />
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
