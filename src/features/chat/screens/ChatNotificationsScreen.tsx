import { Stack, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useRequestsFrom, useRespondToRequest } from '@/features/friends';
import { ActionMenu, Button, EmptyState, ErrorState, IconButton, ListGroup, LoadingState, Notice, Screen, type MenuAction } from '@/shared/components';
import type { ServiceResult } from '@/shared/utils';

import { NotificationRow } from '../components/NotificationRow';
import { notificationRoute } from '../domain/notificationView';
import { refreshInbox, useNotifications } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ChatNotification } from '../types';

/**
 * The bell: everything the server recorded for me except direct and group messages, which live in the Messages tab.
 * Open friend requests are answered right here. Push delivery to a closed phone is not implemented (docs/CHAT-ARCHITECTURE.md).
 */
export function ChatNotificationsScreen() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useNotifications();
  const respond = useRespondToRequest();
  const [problem, setProblem] = useState<string | null>(null);
  const [menu, setMenu] = useState<'all' | ChatNotification | null>(null);
  const items = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);
  const requests = useRequestsFrom(items.flatMap((n) => (n.type === 'friend_request_received' && n.actor ? [n.actor.id] : [])).slice(0, 60)).data;
  const fresh = items.filter((n) => n.readAt === null);
  const earlier = items.filter((n) => n.readAt !== null);

  const run = async (work: Promise<ServiceResult<true>>) => {
    setProblem(null);
    const r = await work;
    if (r.ok) refreshInbox(queryClient);
    else setProblem(r.error.message);
  };
  const open = (n: ChatNotification) => {
    if (n.readAt === null) void run(chatServices.chat.markNotificationsRead([n.id]));
    const route = notificationRoute(n);
    if (route) router.push(route);
  };
  const answer = (n: ChatNotification, requestId: string, accept: boolean) => {
    respond.mutate({ requestId, accept }, { onSuccess: () => void run(chatServices.chat.markNotificationsRead([n.id])) });
  };

  const row = (n: ChatNotification) => {
    const request = n.type === 'friend_request_received' && n.actor ? requests?.find((r) => r.userId === n.actor!.id) : undefined;
    return (
      <NotificationRow
        key={n.id}
        notification={n}
        onPress={() => open(n)}
        onLongPress={() => setMenu(n)}
        actions={
          request ? (
            <>
              <Button label={t('common.shared.accept')} compact disabled={respond.isPending} onPress={() => answer(n, request.id, true)} />
              <Button label={t('common.shared.decline')} compact variant="secondary" disabled={respond.isPending} onPress={() => answer(n, request.id, false)} />
            </>
          ) : undefined
        }
      />
    );
  };

  const settings: MenuAction = { key: 'settings', icon: 'settings-outline', label: t('messages.notifications.settings'), onPress: () => router.push(ROUTES.settings) };
  const actions: MenuAction[] =
    menu === 'all'
      ? [
          ...(fresh.length > 0 ? [{ key: 'readAll', icon: 'check' as const, label: t('messages.notifications.markAllRead'), onPress: () => void run(chatServices.chat.markNotificationsRead(null)) }] : []),
          ...(earlier.length > 0 ? [{ key: 'removeRead', icon: 'trash-outline' as const, label: t('messages.notifications.removeRead'), onPress: () => void run(chatServices.chat.hideNotifications(null)) }] : []),
          settings,
        ]
      : menu
        ? [
            ...(menu.readAt === null ? [{ key: 'read', icon: 'check' as const, label: t('messages.notifications.markRead'), onPress: () => void run(chatServices.chat.markNotificationsRead([menu.id])) }] : []),
            ...(menu.actor ? [{ key: 'profile', icon: 'profile' as const, label: t('messages.notifications.openProfile'), onPress: () => router.push(ROUTES.user(menu.actor!.username)) }] : []),
            { key: 'remove', icon: 'trash-outline', label: t('messages.notifications.remove'), danger: true, onPress: () => void run(chatServices.chat.hideNotifications([menu.id])) },
          ]
        : [];

  return (
    <Screen gap={12} refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()}>
      <Stack.Screen
        options={{
          title: t('messages.notifications.heading'),
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {fresh.length > 0 ? <IconButton icon="check" label={t('messages.notifications.markAllRead')} onPress={() => void run(chatServices.chat.markNotificationsRead(null))} /> : null}
              <IconButton icon="more" label={t('messages.notifications.options')} onPress={() => setMenu('all')} />
            </View>
          ),
        }}
      />
      {problem ? <Notice tone="error" message={problem} /> : null}
      {respond.isError ? <Notice tone="error" message={respond.error.message} /> : null}
      {query.isPending ? <LoadingState layout="list" count={4} /> : null}
      {query.isError && !query.data ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {query.data && items.length === 0 ? <EmptyState icon="notifications-outline" title={t('messages.notifications.empty')} description={t('messages.notifications.emptyText')} /> : null}
      {fresh.length > 0 ? <ListGroup title={t('messages.notifications.groupNew')}>{fresh.map(row)}</ListGroup> : null}
      {earlier.length > 0 ? <ListGroup title={t('messages.notifications.groupEarlier')}>{earlier.map(row)}</ListGroup> : null}
      {query.hasNextPage ? <Button label={t('messages.notifications.older')} variant="secondary" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
      <ActionMenu visible={menu !== null} title={menu === 'all' ? t('messages.notifications.heading') : undefined} actions={actions} onClose={() => setMenu(null)} />
    </Screen>
  );
}
