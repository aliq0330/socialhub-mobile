import { Stack, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { formatAge, useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Button, EmptyState, ErrorState, IconBox, ListGroup, ListRow, LoadingState, Screen } from '@/shared/components';

import { notificationLook, notificationRoute } from '../domain/notificationView';
import { chatKeys, useNotifications } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ChatNotification } from '../types';

/**
 * In-app inbox of the notification events the server records (messages, mentions, invites, requests, likes, levels).
 * Push delivery to the phone is not implemented: this list is the only place they appear.
 */
export function ChatNotificationsScreen() {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useNotifications();
  const venues = useVenueTypes();
  const { colors } = useTheme();

  const refresh = () => void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
  const open = async (n: ChatNotification) => {
    if (n.readAt === null) {
      await chatServices.chat.markNotificationsRead([n.id]);
      refresh();
    }
    const route = notificationRoute(n);
    if (route) router.push(route);
  };
  const markAll = async () => {
    await chatServices.chat.markNotificationsRead(null);
    refresh();
  };

  const row = (n: ChatNotification) => {
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(n.params)) params[k] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    const look = notificationLook(n.type);
    // A room invite also says where the room is.
    const place = n.type === 'venue_invite_received' ? venues.find((v) => v.definition.id === params.venue_id)?.definition.name : undefined;
    const age = formatAge(n.createdAt);
    return (
      <ListRow
        key={n.id}
        leading={<IconBox icon={look.icon} color={look.accent === 'neutral' ? colors.neutralAccent : colors.accents[look.accent]} />}
        title={td(`messages.notifications.${n.type}`, t('messages.notifications.unknown'), params)}
        subtitle={place ? t('messages.notifications.placeAge', { place, age }) : age}
        chevron={false}
        trailing={n.readAt === null ? <View accessibilityLabel={t('messages.notifications.groupNew')} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : undefined}
        onPress={() => void open(n)}
      />
    );
  };
  const fresh = query.data?.filter((n) => n.readAt === null) ?? [];
  const earlier = query.data?.filter((n) => n.readAt !== null) ?? [];
  const header = () => (fresh.length > 0 ? <Button label={t('messages.notifications.markAll')} variant="secondary" compact onPress={() => void markAll()} /> : null);

  return (
    <Screen gap={12} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('messages.notifications.heading'), headerRight: header }} />
      {query.isPending ? <LoadingState layout="list" count={4} /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {query.data && query.data.length === 0 ? <EmptyState icon="notifications-outline" title={t('messages.notifications.empty')} description={t('messages.notifications.emptyText')} /> : null}
      {fresh.length > 0 ? <ListGroup title={t('messages.notifications.groupNew')}>{fresh.map(row)}</ListGroup> : null}
      {earlier.length > 0 ? <ListGroup title={t('messages.notifications.groupEarlier')}>{earlier.map(row)}</ListGroup> : null}
    </Screen>
  );
}
