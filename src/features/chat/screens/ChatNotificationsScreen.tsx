import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatRelative, useT, useTDynamic } from '@/core/i18n';
import { Button, EmptyState, ErrorState, Icon, ListItem, LoadingState, Notice, Screen } from '@/shared/components';

import { chatKeys, useNotifications } from '../hooks/chatQueries';
import { chatServices } from '../services';

/**
 * In-app inbox of the notification events the server records (messages, mentions, invites, requests).
 * Push delivery to the phone is NOT implemented yet: this list is the only place they appear.
 */
export function ChatNotificationsScreen() {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useNotifications();

  const open = async (id: string, conversationId: string | null, unread: boolean, gameRoomId: string | null) => {
    if (unread) {
      await chatServices.chat.markNotificationsRead([id]);
      void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
    }
    if (conversationId) router.push(ROUTES.chat(conversationId));
    else if (gameRoomId) router.push(ROUTES.gameRoom(gameRoomId));
  };
  const markAll = async () => {
    await chatServices.chat.markNotificationsRead(null);
    void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
  };

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Notice tone="info" message={t('messages.notifications.pushNote')} />
      {query.isPending ? <LoadingState layout="list" count={4} /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {query.data && query.data.length === 0 ? <EmptyState icon="notifications-outline" title={t('messages.notifications.empty')} description={t('messages.notifications.emptyText')} /> : null}
      {query.data && query.data.length > 0 ? <Button label={t('messages.notifications.markAll')} variant="ghost" compact onPress={() => void markAll()} /> : null}
      {query.data?.map((n) => {
        const params: Record<string, string> = {};
        for (const [k, v] of Object.entries(n.params)) params[k] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
        return (
          <ListItem
            key={n.id}
            title={td(`messages.notifications.${n.type}`, t('messages.notifications.unknown'), params)}
            subtitle={formatRelative(n.createdAt)}
            leading={<Icon name={n.readAt ? 'notifications-outline' : 'notifications'} size={22} tone={n.readAt ? 'muted' : 'accent'} />}
            onPress={() => void open(n.id, n.conversationId, n.readAt === null, n.type === 'game_invite' && typeof n.params.room_id === 'string' ? n.params.room_id : null)}
          />
        );
      })}
    </Screen>
  );
}
