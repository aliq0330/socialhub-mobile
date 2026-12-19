import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { formatRelative, useT, useTDynamic } from '@/core/i18n';
import { Pressable, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, EmptyState, ErrorState, Icon, LoadingState, NavBar, Notice, Screen, Text, type IconName } from '@/shared/components';

import { chatKeys, useNotifications } from '../hooks/chatQueries';
import { chatServices } from '../services';
import type { ChatNotification } from '../types';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingVertical: 8 },
  well: { width: 46, height: 46, borderRadius: t.radius.button, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
  wellNew: { backgroundColor: t.colors.primarySoft },
  body: { flex: 1, minWidth: 0 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.colors.primary },
  group: { paddingTop: 10 },
});

const ICON: Record<string, IconName> = {
  direct_message: 'messages', group_message: 'messages', mention: 'messages', group_invite: 'people', group_removed: 'people', muted_by_admin: 'bell-off',
  community_join_request: 'people', community_request_approved: 'check', community_request_rejected: 'close', community_invite: 'people', community_announcement: 'bell', game_invite: 'gamepad',
  post_like: 'heart', comment_like: 'heart', post_comment: 'chatbubble-outline', comment_reply: 'chatbubble-outline', post_mention: 'pen', content_removed: 'flag-outline',
  account_restricted: 'shield-outline', restriction_lifted: 'shield-checkmark-outline', report_update: 'flag-outline', appeal_decided: 'shield-checkmark-outline',
};

/** Phase 9 account notifications open the account status screen; report updates open my reports. */
const SAFETY_ROUTE: Record<string, string> = {
  account_restricted: ROUTES.safetyStatus, content_removed: ROUTES.safetyStatus, restriction_lifted: ROUTES.safetyStatus, appeal_decided: ROUTES.safetyStatus, report_update: ROUTES.safetyReports,
};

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
  const styles = useStyles(createStyles);
  const { colors } = useTheme();

  const open = async (id: string, conversationId: string | null, unread: boolean, gameRoomId: string | null, type?: string, postId?: string | null) => {
    if (unread) {
      await chatServices.chat.markNotificationsRead([id]);
      void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
    }
    if (conversationId) router.push(ROUTES.chat(conversationId));
    else if (gameRoomId) router.push(ROUTES.gameRoom(gameRoomId));
    else if (postId) router.push(ROUTES.post(postId));
    else if (type && SAFETY_ROUTE[type]) router.push(SAFETY_ROUTE[type]);
  };
  const markAll = async () => {
    await chatServices.chat.markNotificationsRead(null);
    void queryClient.invalidateQueries({ queryKey: chatKeys.notifications() });
  };

  const row = (n: ChatNotification) => {
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(n.params)) params[k] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    const unread = n.readAt === null;
    return (
      <Pressable
        key={n.id}
        accessibilityRole="button"
        onPress={() => void open(n.id, n.conversationId, unread, n.type === 'game_invite' && typeof n.params.room_id === 'string' ? n.params.room_id : null, n.type, typeof n.params.post_id === 'string' && n.type !== 'content_removed' ? n.params.post_id : null)}
        style={styles.row}
      >
        <View style={[styles.well, unread && styles.wellNew]}>
          <Icon name={ICON[n.type] ?? 'bell'} size={22} color={unread ? colors.primaryInk : colors.textSecondary} />
        </View>
        <View style={styles.body}>
          <Text variant="body" tone={unread ? 'primary' : 'secondary'} style={{ fontSize: 14, lineHeight: 20 }}>{td(`messages.notifications.${n.type}`, t('messages.notifications.unknown'), params)}</Text>
          <Text variant="caption" tone="muted">{formatRelative(n.createdAt)}</Text>
        </View>
        {unread ? <View style={styles.dot} /> : null}
      </Pressable>
    );
  };
  const fresh = query.data?.filter((n) => n.readAt === null) ?? [];
  const earlier = query.data?.filter((n) => n.readAt !== null) ?? [];

  return (
    <Screen safeTop gap={10} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <NavBar right={query.data && fresh.length > 0 ? <Button label={t('messages.notifications.markAll')} variant="ghost" compact onPress={() => void markAll()} /> : undefined} />
      <Text variant="title" accessibilityRole="header" style={{ paddingBottom: 6 }}>{t('messages.notifications.heading')}</Text>
      <Notice tone="info" message={t('messages.notifications.pushNote')} />
      {query.isPending ? <LoadingState layout="list" count={4} /> : null}
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : null}
      {query.data && query.data.length === 0 ? <EmptyState icon="notifications-outline" title={t('messages.notifications.empty')} description={t('messages.notifications.emptyText')} /> : null}
      {fresh.length > 0 ? <Text variant="overline" style={styles.group}>{t('messages.notifications.groupNew')}</Text> : null}
      {fresh.map(row)}
      {earlier.length > 0 ? <Text variant="overline" style={styles.group}>{t('messages.notifications.groupEarlier')}</Text> : null}
      {earlier.map(row)}
    </Screen>
  );
}
